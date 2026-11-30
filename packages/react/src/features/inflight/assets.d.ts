declare module "*.css";
\ndeclare module "*?raw" { const content: string; export default content; }\n
declare module "*.png" { const src: string; export default src; }
