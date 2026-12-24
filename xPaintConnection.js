class XPaintConnection extends SubdomainForeignConnection {
	constructor() {
		super("xPaint");
	}

	async uploadProject(id, file) {
		return await this.uploadFile(`/api/projects/${id}/upload/paintfile/`, file);
	}

	async createNewProject(
		title,
		description,
		notes,
		file,
		isBuild = false
	) {
		if (!file && notes && typeof notes === "object" && "name" in notes) {
			file = notes;
			notes = "";
		}

		if (isBuild) {
			const form = new FormData();
			form.append("title", title);
			form.append("description", description || "");
			form.append("notes", notes || "");
			if (file) form.append("file", file);

			const response = await fetch(`${this.base}/api/projects/new/upload/paintfile/`, {
				method: "POST",
				credentials: "include",
				body: form
			});
			return await response.json();
		}

		const result = await this.post("/api/projects/create", {
			title,
			description: description || "",
			notes: notes || ""
		});
		if (!file || result?.status !== "ok") return result;

		const revision = await this.createProjectRevision(
			result.id,
			file,
			null,
			"",
			false
		);
		return revision?.status === "ok"
			? { ...result, version: revision.version }
			: { ...revision, projectId: result.id };
	}

	async createProjectRevision(
		id,
		source,
		build,
		version,
		sourceIsShared,
		buildIsShared = sourceIsShared
	) {
		const form = new FormData();
		form.append("source", source);
		if (build) form.append("build", build);
		if (version) form.append("version", version);
		form.append("sourceIsShared", String(Boolean(sourceIsShared)));
		form.append("buildIsShared", String(Boolean(buildIsShared)));

		const response = await fetch(`${this.base}/api/projects/${id}/versions`, {
			method: "POST",
			credentials: "include",
			body: form
		});
		return await response.json();
	}

	async createPost(
		title,
		content
	) {
		return await this.post(
			"/api/posts",
			{
				title,
				content
			}
		);
	}

	async getProject(id) {
		return await this.get('/api/projects/' + id + "/metadata/");
	}

	async getProjectVersions(id) {
		return await this.get(`/api/projects/${id}/versions`);
	}

	async setProjectSharing(id, isShared) {
		const response = await fetch(`${this.base}/api/projects/${id}/share`, {
			method: "POST",
			credentials: "include",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ isShared })
		});
		return await response.json();
	}

	async setVersionSharing(projectId, versionId, kind, isShared) {
		const response = await fetch(
			`${this.base}/api/projects/${projectId}/versions/${versionId}/share`,
			{
				method: "POST",
				credentials: "include",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ kind, isShared })
			}
		);
		return await response.json();
	}

	async getProjectComments(id) {
		return await this.get(`/api/projects/${id}/comments`);
	}

	async addProjectComment(id, content) {
		return await this.post(`/api/projects/${id}/comments`, { content });
	}

	async getProjectReplies(id, commentId) {
		return await this.get(`/api/projects/${id}/comments/${commentId}/replies`);
	}

	async addProjectReply(id, commentId, content, parentReplyId = null) {
		const path = parentReplyId === null
			? `/api/projects/${id}/comments/${commentId}/replies`
			: `/api/projects/${id}/comments/${commentId}/replies/${parentReplyId}`;
		return await this.post(path, { content });
	}

	async getPostComments(id) {
		return await this.get(`/api/posts/${id}/comments`);
	}

	async addPostComment(id, content) {
		return await this.post(`/api/posts/${id}/comments`, { content });
	}

	async getPostReplies(id, commentId) {
		return await this.get(`/api/posts/${id}/comments/${commentId}/replies`);
	}

	async addPostReply(id, commentId, content, parentReplyId = null) {
		const path = parentReplyId === null
			? `/api/posts/${id}/comments/${commentId}/replies`
			: `/api/posts/${id}/comments/${commentId}/replies/${parentReplyId}`;
		return await this.post(path, { content });
	}

	async downloadProjectFile(id) {
		return await this.downloadFile(`/api/projects/${id}/download/paintfile/`);
	}

	async listMyProjects() {
		return await this.get("/api/mystuff/projects");
	}

	async get25NewestSharedProjects(offset = 0) {
		return await this.get('/api/projects/list/' + offset + '/');
	}

	async get25NewestPosts(offset = 0) {
		return await this.get('/api/posts/?offset=' + offset);
	}

	async getMyNewestProjects(offset = 0) {
		return await this.listMyProjects();
	}

	async getMyNewestPosts(offset = 0) {
		return await this.get("/api/mystuff/posts/?offset=" + offset);
	}
}

SubdomainForeignConnection.connector = XPaintConnection;