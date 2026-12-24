function xpaintElement(tag, text, className) {
	const element = document.createElement(tag);
	if (text !== undefined) element.textContent = text;
	if (className) element.className = className;
	return element;
}

function xpaintShowStatus(element, message, isError = false) {
	element.textContent = message;
	element.classList.toggle("xpaint-error", isError);
}

function xpaintButton(label, action) {
	const button = xpaintElement("button", label);
	button.type = "button";
	button.addEventListener("click", action);
	return button;
}

async function xpaintDownload(path, filename, statusElement) {
	try {
		const response = await fetch(`${Subdomain.base}${path}`, {
			credentials: "include"
		});
		if (!response.ok) {
			const error = await response.json().catch(() => null);
			throw new Error(error?.status || `Download failed (${response.status})`);
		}

		const url = URL.createObjectURL(await response.blob());
		const link = document.createElement("a");
		link.href = url;
		link.download = filename;
		link.click();
		setTimeout(() => URL.revokeObjectURL(url), 30000);
	} catch (error) {
		xpaintShowStatus(statusElement, error.message, true);
	}
}

function xpaintCreateReplyForm(onSubmit) {
	const form = xpaintElement("form", undefined, "xpaint-reply-form");
	const input = xpaintElement("textarea");
	input.rows = 2;
	input.maxLength = 5000;
	input.required = true;
	input.placeholder = "Write a reply";
	const submit = xpaintElement("button", "Reply");
	submit.type = "submit";
	const status = xpaintElement("p", undefined, "xpaint-status");
	form.append(input, submit, status);
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		submit.disabled = true;
		xpaintShowStatus(status, "Posting...");
		try {
			await onSubmit(input.value.trim());
		} catch (error) {
			xpaintShowStatus(status, error.message, true);
		} finally {
			submit.disabled = false;
		}
	});
	return form;
}

async function xpaintSetupComments({ root, loggedIn, list, listReplies, addComment, addReply }) {
	root.replaceChildren();
	const status = xpaintElement("p", undefined, "xpaint-status");
	const form = xpaintElement("form", undefined, "xpaint-comment-form");
	const input = xpaintElement("textarea");
	input.rows = 3;
	input.maxLength = 5000;
	input.required = true;
	input.placeholder = "Add a comment";
	const submit = xpaintElement("button", "Comment");
	submit.type = "submit";
	form.append(input, submit);
	if (!loggedIn) {
		form.hidden = true;
		root.append(xpaintElement("p", "Log in to comment."));
	}
	root.append(form, status);

	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		submit.disabled = true;
		xpaintShowStatus(status, "Posting...");
		try {
			const result = await addComment(input.value.trim());
			if (!result || result.status !== "ok") {
				throw new Error(result?.status || result?.error || "Could not post comment.");
			}
			input.value = "";
			await refresh();
			xpaintShowStatus(status, "");
		} catch (error) {
			xpaintShowStatus(status, error.message, true);
		} finally {
			submit.disabled = false;
		}
	});

	async function refresh() {
		const result = await list();
		if (!result || result.status !== "ok" || !Array.isArray(result.comments)) {
			throw new Error(result?.status || result?.error || "Could not load comments.");
		}

		const previousComments = root.querySelector(".xpaint-comments-list");
		if (previousComments) previousComments.remove();
		const commentsList = xpaintElement("div", undefined, "xpaint-comments-list");
		if (result.comments.length === 0) {
			commentsList.append(xpaintElement("p", "No comments yet."));
		}
		const repliesByComment = await Promise.all(result.comments.map(async (comment) => {
			const repliesResult = await listReplies(comment.id);
			if (!repliesResult || repliesResult.status !== "ok" || !Array.isArray(repliesResult.replies)) {
				throw new Error(repliesResult?.status || repliesResult?.error || "Could not load replies.");
			}
			return repliesResult.replies;
		}));

		const renderReplyTree = (replyList, parentId, commentId, ancestors = new Set()) => {
			const children = replyList.filter((reply) => {
				if (parentId === null) {
					return reply.isReplyToComment === 1 ||
						reply.isReplyToComment === true ||
						reply.replyid == null;
				}
				return String(reply.replyid) === String(parentId) &&
					reply.isReplyToComment !== 1 &&
					reply.isReplyToComment !== true;
			});
			const listElement = xpaintElement("div", undefined, "xpaint-replies");

			for (const reply of children) {
				if (ancestors.has(String(reply.id))) continue;
				const card = xpaintElement("article", undefined, "xpaint-comment");
				card.append(
					xpaintElement("strong", reply.author || `User ${reply.authorid}`),
					xpaintElement("p", reply.content),
					xpaintElement("small", reply.created_at || "")
				);
				const childReplies = renderReplyTree(
					replyList,
					reply.id,
					commentId,
					new Set([...ancestors, String(reply.id)])
				);
				if (loggedIn) {
					const toggle = xpaintButton("Reply", () => {
						const existing = card.querySelector(".xpaint-reply-form");
						if (existing) {
							existing.remove();
							return;
						}
						card.append(xpaintCreateReplyForm(async (content) => {
							if (!content) throw new Error("Write a reply first.");
							const response = await addReply(reply.id, content, commentId);
							if (!response || response.status !== "ok") {
								throw new Error(response?.status || response?.error || "Could not post reply.");
							}
							await refresh();
						}));
					});
					card.append(toggle);
				}
				if (childReplies.childElementCount) card.append(childReplies);
				listElement.append(card);
			}
			return listElement;
		};

		for (const [index, comment] of result.comments.entries()) {
			const card = xpaintElement("article", undefined, "xpaint-comment");
			card.append(
				xpaintElement("strong", comment.author || `User ${comment.authorid}`),
				xpaintElement("p", comment.content),
				xpaintElement("small", comment.created_at || "")
			);
			if (loggedIn) {
				card.append(xpaintButton("Reply", () => {
					const existing = card.querySelector(".xpaint-reply-form");
					if (existing) {
						existing.remove();
						return;
					}
					card.append(xpaintCreateReplyForm(async (content) => {
						if (!content) throw new Error("Write a reply first.");
						const response = await addReply(null, content, comment.id);
						if (!response || response.status !== "ok") {
							throw new Error(response?.status || response?.error || "Could not post reply.");
						}
						await refresh();
					}));
				}));
			}
			const replies = renderReplyTree(repliesByComment[index], null, comment.id);
			if (replies.childElementCount) card.append(replies);
			commentsList.append(card);
		}
		root.append(commentsList);
	}

	try {
		await refresh();
	} catch (error) {
		xpaintShowStatus(status, error.message, true);
	}
}

async function xpaintLoadProjectPage() {
	const id = new URLSearchParams(location.search).get("id");
	const title = document.getElementById("project-title");
	const notes = document.getElementById("project-notes");
	const actions = document.getElementById("project-actions");
	const versionsRoot = document.getElementById("project-versions");
	const commentsRoot = document.getElementById("project-comments");
	const status = document.getElementById("project-status");
	if (!id) {
		xpaintShowStatus(status, "Project ID is missing.", true);
		return;
	}

	try {
		const [project, user] = await Promise.all([
			Subdomain.getProject(id),
			Subdomain.isLoggedIn()
		]);
		if (!project || project.status || project.error) {
			throw new Error(project?.status || project?.error || "Could not load this project.");
		}
		title.textContent = project.title || "Untitled project";
		notes.textContent = project.notes || project.description || "";
		document.title = `${project.title || "Project"} - Paint.CocoInk.ink`;
		const isOwner = user?.id != null && String(project.ownerid) === String(user.id);
		const isLoggedIn = user?.id != null;

		if (isOwner) {
			const sharingState = xpaintElement(
				"span",
				Number(project.isShared) === 1 ? " Project is shared." : " Project is private."
			);
			const shareButton = xpaintButton(
				Number(project.isShared) === 1 ? "Unshare project" : "Share project",
				async () => {
					shareButton.disabled = true;
					try {
						const result = await Subdomain.setProjectSharing(
							id,
							Number(project.isShared) !== 1
						);
						if (result?.status !== "ok") {
							throw new Error(result?.status || result?.error || "Could not update sharing.");
						}
						project.isShared = result.isShared ? 1 : 0;
						shareButton.textContent = result.isShared ? "Unshare project" : "Share project";
						sharingState.textContent = result.isShared
							? " Project is shared."
							: " Project is private.";
					} catch (error) {
						xpaintShowStatus(status, error.message, true);
					} finally {
						shareButton.disabled = false;
					}
				}
			);
			actions.append(shareButton);
			actions.append(sharingState);
			actions.append(xpaintElement(
				"small",
				" Share revisions individually to make their files available to visitors."
			));

			const uploadForm = xpaintElement("form", undefined, "xpaint-upload-form");
			uploadForm.append(xpaintElement("h3", "Upload a new revision"));
			const source = xpaintElement("input");
			source.type = "file";
			source.accept = ".xpaint";
			source.required = true;
			const build = xpaintElement("input");
			build.type = "file";
			build.accept = ".xpe";
			const versionName = xpaintElement("input");
			versionName.type = "text";
			versionName.maxLength = 120;
			versionName.placeholder = "Revision name (optional)";
			const sourceShareLabel = xpaintElement("label");
			const sourceShare = xpaintElement("input");
			sourceShare.type = "checkbox";
			sourceShare.checked = Number(project.isShared) === 1;
			sourceShareLabel.append(sourceShare, document.createTextNode(" Share source"));
			const buildShareLabel = xpaintElement("label");
			const buildShare = xpaintElement("input");
			buildShare.type = "checkbox";
			buildShare.checked = Number(project.isShared) === 1;
			buildShare.disabled = true;
			buildShareLabel.append(buildShare, document.createTextNode(" Share build"));
			build.addEventListener("change", () => {
				buildShare.disabled = build.files.length === 0;
				if (buildShare.disabled) buildShare.checked = false;
			});
			const uploadButton = xpaintElement("button", "Upload revision");
			uploadButton.type = "submit";
			uploadForm.append(
				xpaintElement("label", "Source (.xpaint)"),
				source,
				xpaintElement("label", "Build (.xpe, optional)"),
				build,
				versionName,
				sourceShareLabel,
				buildShareLabel,
				uploadButton
			);
			uploadForm.addEventListener("submit", async (event) => {
				event.preventDefault();
				uploadButton.disabled = true;
				xpaintShowStatus(status, "Uploading revision...");
				try {
					const result = await Subdomain.createProjectRevision(
						id,
						source.files[0],
						build.files[0],
						versionName.value.trim(),
						sourceShare.checked,
						buildShare.checked
					);
					if (result?.status !== "ok") {
						throw new Error(result?.status || result?.error || "Could not upload revision.");
					}
					uploadForm.reset();
					sourceShare.checked = Number(project.isShared) === 1;
					buildShare.checked = Number(project.isShared) === 1;
					buildShare.disabled = true;
					xpaintShowStatus(status, "Revision uploaded.");
					await loadVersions();
				} catch (error) {
					xpaintShowStatus(status, error.message, true);
				} finally {
					uploadButton.disabled = false;
				}
			});
			actions.append(uploadForm);
		}

		async function loadVersions() {
			const result = await Subdomain.getProjectVersions(id);
			if (!result || result.status !== "ok" || !Array.isArray(result.versions)) {
				throw new Error(result?.status || result?.error || "Could not load revisions.");
			}
			versionsRoot.replaceChildren();
			if (result.versions.length === 0) {
				versionsRoot.append(xpaintElement("p", "No revisions available."));
				return;
			}
			for (const version of result.versions) {
				const item = xpaintElement("article", undefined, "xpaint-version");
				item.append(xpaintElement(
					"h3",
					version.version || `Revision ${new Date(version.createdAt).toLocaleString()}`
				));
				if (version.source?.name) item.append(xpaintElement("p", `Source: ${version.source.name}`));
				if (version.build?.name) item.append(xpaintElement("p", `Build: ${version.build.name}`));
				item.append(xpaintElement(
					"p",
					version.sourceIsShared ? "Source is shared." : "Source is private."
				));
				if (version.sourceUrl) {
					item.append(xpaintButton("Download source", () => xpaintDownload(
						`/api/projects/${id}/versions/${version.id}/source`,
						version.source?.name || "project.xpaint",
						status
					)));
				}
				if (isOwner) {
					item.append(xpaintButton(
						version.sourceIsShared ? "Unshare source" : "Share source",
						(event) => updateFileSharing("source", version, event.currentTarget)
					));
				}
				if (version.buildUrl) {
					item.append(xpaintElement(
						"p",
						version.buildIsShared ? "Build is shared." : "Build is private."
					));
					item.append(xpaintButton("Download build", () => xpaintDownload(
						`/api/projects/${id}/versions/${version.id}/build`,
						version.build?.name || "project.xpe",
						status
					)));
					item.append(xpaintButton(
						version.buildIsShared ? "Unshare build" : "Share build",
						(event) => updateFileSharing("build", version, event.currentTarget)
					));
				}
				versionsRoot.append(item);
			}
		}

		async function updateFileSharing(kind, version, button) {
			button.disabled = true;
			try {
				const updated = await Subdomain.setVersionSharing(
					id,
					version.id,
					kind,
					kind === "source" ? !version.sourceIsShared : !version.buildIsShared
				);
				if (updated?.status !== "ok") {
					throw new Error(updated?.status || updated?.error || `Could not update ${kind} sharing.`);
				}
				await loadVersions();
			} catch (error) {
				xpaintShowStatus(status, error.message, true);
			} finally {
				button.disabled = false;
			}
		}

		try {
			await loadVersions();
		} catch (error) {
			xpaintShowStatus(status, error.message, true);
		}
		await xpaintSetupComments({
			root: commentsRoot,
			loggedIn: isLoggedIn,
			list: () => Subdomain.getProjectComments(id),
			listReplies: (commentId) => Subdomain.getProjectReplies(id, commentId),
			addComment: (content) => Subdomain.addProjectComment(id, content),
			addReply: (parentReplyId, content, commentId) =>
				Subdomain.addProjectReply(id, commentId, content, parentReplyId)
		});
	} catch (error) {
		xpaintShowStatus(status, error.message, true);
	}
}

async function xpaintLoadPostPage() {
	const id = new URLSearchParams(location.search).get("id");
	const title = document.getElementById("post-title");
	const content = document.getElementById("post-content");
	const commentsRoot = document.getElementById("post-comments");
	const status = document.getElementById("post-status");
	if (!id) {
		xpaintShowStatus(status, "Post ID is missing.", true);
		return;
	}

	try {
		const [result, user] = await Promise.all([
			getPostById(Number(id)),
			Subdomain.isLoggedIn()
		]);
		if (!result || result.status !== "ok" || !result.post) {
			throw new Error(result?.status || result?.error || "Could not load this post.");
		}
		title.textContent = result.post.title || "";
		content.replaceChildren(
			xpaintElement("a", result.post.author || "Unknown author"),
			document.createTextNode(` - ${result.post.content || ""}`)
		);
		const authorLink = content.querySelector("a");
		authorLink.href = `/user.html?username=${encodeURIComponent(result.post.author || "")}`;
		document.title = `${result.post.title || "Post"} - Paint.CocoInk.ink`;
		await xpaintSetupComments({
			root: commentsRoot,
			loggedIn: user?.id != null,
			list: () => Subdomain.getPostComments(id),
			listReplies: (commentId) => Subdomain.getPostReplies(id, commentId),
			addComment: (text) => Subdomain.addPostComment(id, text),
			addReply: (parentReplyId, text, commentId) =>
				Subdomain.addPostReply(id, commentId, text, parentReplyId)
		});
	} catch (error) {
		xpaintShowStatus(status, error.message, true);
	}
}

document.addEventListener("DOMContentLoaded", () => {
	if (document.getElementById("project-versions")) xpaintLoadProjectPage();
	if (document.getElementById("post-comments")) xpaintLoadPostPage();
});
