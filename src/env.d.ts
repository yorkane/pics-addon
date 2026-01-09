/// <reference types="@rsbuild/core/types" />

declare module '*.svg' {
  const content: string;
  export default content;
}
declare module '*.svg?react' {
  const ReactComponent: React.FunctionComponent<React.SVGProps<SVGSVGElement>>;
  export default ReactComponent;
}

// PICS API environment variables
interface ImportMetaEnv {
  readonly PICS_API_BASE_URL?: string;
  readonly PICS_API_KEY?: string;
  readonly PICS_UPLOAD_CATALOG?: string;
  readonly PICS_SEARCH_CATALOG?: string;
  readonly PICS_UPLOADER_NAME?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

// Global constants defined at build time
declare const __PICS_UPLOAD_CATALOG__: string;
declare const __PICS_UPLOADER_NAME__: string;
