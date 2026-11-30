// جلب الصفوف على دفعات لتجاوز سقف 1000 صف وتقسيم قوائم IN الطويلة.
const PAGE_SIZE=1000,IN_CHUNK=100;
export async function fetchAllRows(makeQuery,ids=null,{sortKey=null,limit=null}={}){
 const chunks=[];
 if(ids===null)chunks.push(null);else for(let i=0;i<ids.length;i+=IN_CHUNK)chunks.push(ids.slice(i,i+IN_CHUNK));
 const rows=[];
 for(const chunk of chunks){for(let from=0;;from+=PAGE_SIZE){
  const {data,error}=await makeQuery(chunk).range(from,from+PAGE_SIZE-1);
  if(error)throw error;const batch=data||[];rows.push(...batch);
  if(batch.length<PAGE_SIZE)break;if(limit&&rows.length>=limit)break;
 }}
 if(sortKey)rows.sort((a,b)=>String(b[sortKey]??"").localeCompare(String(a[sortKey]??"")));
 return limit?rows.slice(0,limit):rows;
}
