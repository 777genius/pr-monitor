import { group } from "@get-modular/assembly";
import { githubModule } from "./github-pull-requests.module.js";

export const githubGroup = group("github-pull-requests", [githubModule]);
