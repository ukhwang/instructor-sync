"use client";

import { useState } from "react";
import { Zap } from "lucide-react";
import { QuickAssignDrawer, type LessonContext } from "./QuickAssignDrawer";
import { generateWhyAction, assignHomeworkAction } from "@/app/actions/homework";
import type { Homework, Member } from "@/lib/types";

interface QuickAssignTriggerProps {
  members: Member[];
  prefilledMember?: Member | null;
  buttonLabel?: string;
  buttonClassName?: string;
  lastHomeworkByMemberId?: Partial<Record<string, Homework>>;
  lesson?: LessonContext | null;
  className?: string;
  onAssigned?: (homework: Homework) => void;
}

export function QuickAssignTrigger({
  members,
  prefilledMember = null,
  buttonLabel = "⚡ 15초 빠른 숙제 출제",
  buttonClassName = "",
  lastHomeworkByMemberId = {},
  lesson = null,
  className = "",
  onAssigned,
}: QuickAssignTriggerProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={
          buttonClassName ||
          `ds-btn-ink text-sm ${className}`
        }
      >
        <Zap className="size-4" aria-hidden />
        <span>{buttonLabel}</span>
      </button>

      <QuickAssignDrawer
        open={open}
        onOpenChange={setOpen}
        members={members}
        prefilledMember={prefilledMember}
        lastHomeworkByMemberId={lastHomeworkByMemberId}
        lesson={lesson}
        onGenerateWhy={generateWhyAction}
        onAssign={assignHomeworkAction}
        onAssigned={onAssigned}
      />
    </>
  );
}
