export function isRepositoryKey(value) {
    return (value !== null &&
        typeof value === "object" &&
        "provider" in value &&
        "owner" in value &&
        "repo" in value &&
        value.provider === "github" &&
        typeof value.owner === "string" &&
        typeof value.repo === "string" &&
        /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i.test(value.owner) &&
        /^[a-z\d_.-]{1,100}$/i.test(value.repo) &&
        value.repo !== "." &&
        value.repo !== "..");
}
function remoteUrl(remote) {
    let url;
    try {
        url = new URL(remote);
    }
    catch {
        return null;
    }
    if (url.hostname.toLowerCase() !== "github.com" ||
        url.search !== "" ||
        url.hash !== "" ||
        url.password !== "") {
        return null;
    }
    if (url.protocol === "https:") {
        return url.username === "" && url.port === "" ? url : null;
    }
    if (url.protocol === "ssh:") {
        return url.username === "git" && (url.port === "" || url.port === "22") ? url : null;
    }
    return null;
}
/** Accept canonical GitHub HTTPS and Git SSH remotes; credentials and other hosts are rejected. */
export function parseGitHubRemote(remote) {
    if (remote.length > 512 || /[\s\\%?#]/.test(remote) || /(?:^|\/)\.{1,2}(?:\/|$)/.test(remote)) {
        return null;
    }
    const scp = /^git@github\.com:([^/]+)\/([^/]+)$/i.exec(remote);
    let owner;
    let repo;
    if (scp !== null) {
        owner = scp[1];
        repo = scp[2];
    }
    else {
        const url = remoteUrl(remote);
        if (url === null) {
            return null;
        }
        const parts = url.pathname.replace(/\/$/, "").split("/");
        if (parts.length !== 3) {
            return null;
        }
        owner = parts[1];
        repo = parts[2];
    }
    if (owner === undefined || repo === undefined) {
        return null;
    }
    const key = {
        provider: "github",
        owner: owner.toLowerCase(),
        repo: repo.replace(/\.git$/i, "").toLowerCase(),
    };
    return isRepositoryKey(key) ? key : null;
}
//# sourceMappingURL=remote.js.map