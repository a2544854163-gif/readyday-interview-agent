import { env } from "cloudflare:workers";
export async function POST(request:Request){
  try{ const form=await request.formData(),file=form.get("file"); if(!(file instanceof File))return Response.json({error:"请选择文件"},{status:400}); if(file.size>12*1024*1024)return Response.json({error:"文件不能超过 12MB"},{status:400}); const allowed=["image/jpeg","image/png","image/webp","application/pdf","text/plain"]; if(!allowed.includes(file.type))return Response.json({error:"暂不支持该文件格式"},{status:400}); const key=`uploads/${Date.now()}-${crypto.randomUUID()}-${file.name}`; await env.UPLOADS.put(key,await file.arrayBuffer(),{httpMetadata:{contentType:file.type}}); return Response.json({filename:file.name,contentType:file.type,size:file.size,key,status:"uploaded"}); }
  catch(e){return Response.json({error:e instanceof Error?e.message:"上传失败"},{status:500});}
}
