interface D1Result<T=unknown>{results:T[];success:boolean;meta?:Record<string,unknown>}
interface D1PreparedStatement{
  bind(...values:unknown[]):D1PreparedStatement;
  run<T=unknown>():Promise<D1Result<T>>;
  all<T=unknown>():Promise<D1Result<T>>;
  first<T=unknown>():Promise<T|null>;
}
interface D1Database{
  prepare(sql:string):D1PreparedStatement;
  batch<T=unknown>(statements:D1PreparedStatement[]):Promise<D1Result<T>[]>;
}
interface R2ObjectBody{arrayBuffer():Promise<ArrayBuffer>;text():Promise<string>;httpMetadata?:{contentType?:string}}
interface R2Bucket{
  put(key:string,value:ArrayBuffer|ReadableStream,options?:Record<string,unknown>):Promise<unknown>;
  get(key:string):Promise<R2ObjectBody|null>;
  delete(key:string):Promise<void>;
}
interface Fetcher{fetch(request:Request):Promise<Response>}
declare module "cloudflare:workers"{export const env:{DB:D1Database;UPLOADS:R2Bucket;ASSETS?:Fetcher;AI_PROVIDER?:string;DASHSCOPE_API_KEY?:string;BAILIAN_BASE_URL?:string;BAILIAN_MODEL?:string;BAILIAN_VISION_MODEL?:string;BAILIAN_DOCUMENT_MODEL?:string;OPENAI_API_KEY?:string;OPENAI_MODEL?:string}}
