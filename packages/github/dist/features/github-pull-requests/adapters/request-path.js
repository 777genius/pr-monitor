import { isRepositoryKey } from "./remote.js";
function validParameter(key, value) {
    switch (key) {
        case "page":
            return /^[1-9]\d{0,3}$/.test(value) && Number(value) <= 1000;
        case "per_page":
            return /^[1-9]\d{0,2}$/.test(value) && Number(value) <= 100;
        case "sha":
        case "head_sha":
            return /^[a-f\d]{40,64}$/i.test(value);
        case "filter":
            return value === "latest";
        case "state":
            return value === "open";
        case "sort":
            return value === "updated";
        case "direction":
            return value === "desc";
        default:
            return false;
    }
}
function validQuery(query) {
    if (query === undefined) {
        return true;
    }
    if (!/^[a-z\d_=-]+(?:&[a-z\d_=-]+)*$/i.test(query)) {
        return false;
    }
    const seen = new Set();
    for (const [key, value] of new URLSearchParams(query)) {
        if (seen.has(key) || !validParameter(key, value)) {
            return false;
        }
        seen.add(key);
    }
    return true;
}
/** Shared transport allowlist. Hosts additionally bind the repository to their authorization scope. */
export function isGitHubReadPath(path) {
    if (path.length > 1024 || /[#\\\s]/.test(path)) {
        return false;
    }
    const [pathname, query, extra] = path.split("?");
    if (pathname === undefined || pathname.includes("%") || extra !== undefined) {
        return false;
    }
    const match = /^\/repos\/([^/]+)\/([^/]+)\/(.+)$/.exec(pathname);
    const owner = match?.[1];
    const repo = match?.[2];
    const resource = match?.[3];
    if (owner === undefined || repo === undefined || resource === undefined) {
        return false;
    }
    if (!isRepositoryKey({ provider: "github", owner, repo })) {
        return false;
    }
    return validResource(resource, query);
}
function validResource(resource, query) {
    if (resource === "actions/runs" && shippingQuery(query)) {
        return true;
    }
    if (resource === "actions/runs" && historyQuery(query)) {
        return true;
    }
    // Read only a workflow file at an immutable commit, never arbitrary repository contents.
    if (/^contents\/[.]github\/workflows\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,127}\.ya?ml$/.test(resource)) {
        return query !== undefined && /^ref=(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(query);
    }
    if (resource === "deployments") {
        return (query !== undefined &&
            /^sha=(?:[a-f0-9]{40}|[a-f0-9]{64})&per_page=100&page=[1-9]\d{0,3}$/i.test(query) &&
            validQuery(query));
    }
    if (/^deployments\/[1-9]\d*\/statuses$/.test(resource)) {
        return (query !== undefined && /^per_page=100&page=[1-9]\d{0,3}$/.test(query) && validQuery(query));
    }
    const allowed = /^(?:pulls(?:\/[1-9]\d*(?:\/reviews)?)?|commits\/[a-f\d]{40,64}\/(?:check-runs|statuses)|actions\/runs(?:\/[1-9]\d*\/attempts\/[1-9]\d*(?:\/jobs)?)?)$/i;
    return allowed.test(resource) && validQuery(query);
}
/** Only the fixed single-page default-branch push query admits an encoded branch. */
function invalidRefCharacter(branch) {
    for (let index = 0; index < branch.length; index += 1) {
        const code = branch.charCodeAt(index);
        if (code <= 32 || code === 127 || "~^:?*[\\".includes(branch.charAt(index))) {
            return true;
        }
    }
    return false;
}
function shippingQuery(query) {
    const match = /^event=push&branch=([^&]+)&per_page=100&page=1$/.exec(query ?? "");
    if (!match) {
        return false;
    }
    try {
        const branch = decodeURIComponent(match[1]);
        return (encodeURIComponent(branch) === match[1] &&
            branch.length > 0 &&
            branch.length <= 512 &&
            branch !== "@" &&
            !invalidRefCharacter(branch) &&
            !branch.startsWith("/") &&
            !branch.includes("..") &&
            !branch.includes("@{") &&
            !branch.includes("//") &&
            !branch.endsWith("/") &&
            !branch.endsWith(".") &&
            !branch.split("/").some((part) => part.endsWith(".lock") || part.startsWith(".")));
    }
    catch {
        return false;
    }
}
function historyQuery(query) {
    if (query === undefined) {
        return false;
    }
    const match = /^status=success&created=(\d{4}-\d{2}-\d{2})[.][.](\d{4}-\d{2}-\d{2})&per_page=100&page=[1-4]$/.exec(query);
    if (!match) {
        return false;
    }
    const from = Date.parse(match[1]);
    const to = Date.parse(match[2]);
    return (Number.isFinite(from) &&
        Number.isFinite(to) &&
        to >= from &&
        to - from <= 8 * 24 * 60 * 60_000 &&
        new Date(from).toISOString().slice(0, 10) === match[1] &&
        new Date(to).toISOString().slice(0, 10) === match[2]);
}
//# sourceMappingURL=request-path.js.map