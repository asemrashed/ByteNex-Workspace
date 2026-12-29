"use client";

import { useState, useTransition, useEffect } from "react";
import { getTaskComments, addTaskComment, TaskCommentDTO } from "@/app/actions/task-comments";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export function TaskCommentsSection({ taskId }: { taskId: string }) {
  const [comments, setComments] = useState<TaskCommentDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [content, setContent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let active = true;
    getTaskComments(taskId)
      .then((res) => {
        if (active) {
          setComments(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err.message || "Failed to load comments");
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [taskId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;

    const fd = new FormData();
    fd.append("content", content);

    startTransition(async () => {
      try {
        setError(null);
        const newComment = await addTaskComment(taskId, fd);
        setComments((prev) => [...prev, newComment]);
        setContent("");
      } catch (err: any) {
        setError(err.message || "Failed to add comment");
      }
    });
  };

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold">Comments & Discussion</h3>

      {loading ? (
        <p className="text-xs text-muted-foreground">Loading comments...</p>
      ) : error ? (
        <p className="text-xs text-destructive">{error}</p>
      ) : comments.length === 0 ? (
        <p className="text-xs text-muted-foreground">No comments yet. Start the conversation below.</p>
      ) : (
        <div className="space-y-3">
          {comments.map((c) => (
            <div key={c.id} className="rounded-lg border bg-muted/30 p-3 space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-foreground">
                  {c.author.name || c.author.email}
                </span>
                <span className="text-muted-foreground">
                  {new Date(c.createdAt).toLocaleString("en-US", {
                    timeZone: "Asia/Dhaka",
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </span>
              </div>
              <p className="text-xs text-foreground whitespace-pre-wrap">{c.content}</p>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-2 pt-2">
        <Textarea
          placeholder="Write a comment..."
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={2}
          className="text-xs"
        />
        {error && <p className="text-xs text-destructive">{error}</p>}
        <div className="flex justify-end">
          <Button type="submit" size="sm" disabled={isPending || !content.trim()}>
            {isPending ? "Posting..." : "Post Comment"}
          </Button>
        </div>
      </form>
    </div>
  );
}
