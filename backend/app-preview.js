// Keep returning a denial so cached preview clients also clear their opt-in.
export async function appPreview(req,env,cors,h){
 return h.json({success:false},req.method==='GET'?403:405,cors)
}
