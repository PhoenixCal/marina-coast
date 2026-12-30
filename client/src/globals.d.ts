declare module "*.css";
declare module "*.mp3" {
  const src: string;
  export default src;
}

interface ImportMeta { glob: (p:string,o?:unknown)=>Record<string,unknown> }
