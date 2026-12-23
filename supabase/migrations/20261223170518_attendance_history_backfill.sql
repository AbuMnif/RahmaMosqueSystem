-- منظومة عَون: السماح باستكمال التحضير التاريخي لطلاب الحلقة.
-- لا يُنشأ تسجيل عضوية بأثر رجعي؛ يكفي أن يكون الطالب مرتبطًا بهذه الحلقة في سجل التسجيلات
-- في أي فترة. تبقى بقية السجلات التعليمية مقيدة بتاريخ التسجيل المعتاد.

CREATE OR REPLACE FUNCTION public.protect_learning_record()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_activity_date DATE;
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF NEW.created_by IS DISTINCT FROM auth.uid()
           AND NOT public.is_admin_or_supervisor() THEN
            RAISE EXCEPTION 'غير مسموح بتحديد منشئ السجل';
        END IF;

        IF NOT public.is_admin_or_supervisor() THEN
            IF NOT public.is_teacher_for_class(NEW.class_id) THEN
                RAISE EXCEPTION 'أنت غير مرتبط بهذه الحلقة';
            END IF;

            IF TG_TABLE_NAME = 'exams' THEN
                RETURN NEW;
            END IF;

            IF TG_TABLE_NAME = 'exam_results' THEN
                RAISE EXCEPTION 'يجب تسجيل نتائج الاختبارات من خلال آلية الاختبارات';
            END IF;

            IF TG_TABLE_NAME = 'attendance_records' THEN
                -- يسمح بالتحضير التاريخي إذا كان الطالب مرتبطًا بهذه الحلقة في أي فترة،
                -- حتى لو أُضيف إلى النظام بعد تاريخ الحضور المراد تسجيله.
                IF NOT EXISTS (
                    SELECT 1
                    FROM public.student_enrollments se
                    WHERE se.student_id = NEW.student_id
                      AND se.class_id = NEW.class_id
                ) THEN
                    RAISE EXCEPTION 'الطالب غير مرتبط بهذه الحلقة. أضفه إلى الحلقة أولاً';
                END IF;

                RETURN NEW;
            ELSIF TG_TABLE_NAME = 'memorization_records' THEN
                v_activity_date := NEW.record_date;
            ELSIF TG_TABLE_NAME = 'teacher_notes' THEN
                v_activity_date := NEW.note_date;
            END IF;

            IF NOT public.is_student_enrolled_on_date(
                NEW.student_id,
                NEW.class_id,
                v_activity_date
            ) THEN
                RAISE EXCEPTION 'الطالب غير مسجل في هذه الحلقة بتاريخ السجل';
            END IF;
        END IF;

        RETURN NEW;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF public.is_admin_or_supervisor() THEN
            RETURN NEW;
        END IF;

        IF OLD.created_by IS DISTINCT FROM auth.uid() THEN
            RAISE EXCEPTION 'لا يمكنك تعديل سجل لم تقم بإنشائه';
        END IF;

        IF OLD.id IS DISTINCT FROM NEW.id
           OR OLD.client_operation_id IS DISTINCT FROM NEW.client_operation_id
           OR OLD.student_id IS DISTINCT FROM NEW.student_id
           OR OLD.class_id IS DISTINCT FROM NEW.class_id
           OR OLD.created_by IS DISTINCT FROM NEW.created_by
           OR OLD.created_at IS DISTINCT FROM NEW.created_at THEN
            RAISE EXCEPTION 'لا يمكن تغيير بيانات تعريف السجل';
        END IF;

        IF OLD.created_at < NOW() - INTERVAL '24 hours' THEN
            RAISE EXCEPTION 'انتهت مهلة التعديل. يجب إرسال طلب تعديل للمشرف';
        END IF;

        RETURN NEW;
    END IF;

    RETURN NEW;
END;
$function$;

DROP POLICY IF EXISTS attendance_teacher_insert ON public.attendance_records;

CREATE POLICY attendance_teacher_insert
ON public.attendance_records
FOR INSERT
TO authenticated
WITH CHECK (
    created_by = (SELECT auth.uid())
    AND public.is_teacher_for_class(class_id)
    AND EXISTS (
        SELECT 1
        FROM public.student_enrollments se
        WHERE se.student_id = attendance_records.student_id
          AND se.class_id = attendance_records.class_id
    )
);
