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
		file,
		isBuild = false
	) {
		const form = new FormData();

		form.append("title", title);
		form.append(
			"description",
			description || ""
		);

		form.append(
			"file",
			file
		);

		url = this.base + (isBuild) ? `/api/projects/new/upload/paintfile/` : `/api/projects/new/`;

		const response = await fetch(
			url,
			{
				method: "POST",
				credentials: "include",
				body: form
			}
		);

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