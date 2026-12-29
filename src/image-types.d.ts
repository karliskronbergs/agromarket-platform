// Types for static image imports (import heroDesktop from "../public/x.jpg").
// next-env.d.ts loads these too, but it's gitignored and only written by
// `next build`/`next dev` -- CI runs `tsc --noEmit` before building, where
// without this file every image import is "Cannot find module".
/// <reference types="next/image-types/global" />
