import type { User, UserRole } from "@prisma/client";

const order: Record<UserRole, number> = {
  viewer: 0,
  writer: 1,
  editor: 2,
  admin: 3,
  owner: 4,
};

export function roleAtLeast(user: Pick<User, "role">, min: UserRole): boolean {
  return order[user.role] >= order[min];
}

export function canManageUsers(user: Pick<User, "role">): boolean {
  return user.role === "owner" || user.role === "admin";
}

export function canChangeRoles(user: Pick<User, "role">): boolean {
  return user.role === "owner" || user.role === "admin";
}

export function canEditCriteria(user: Pick<User, "role">): boolean {
  return user.role === "owner" || user.role === "admin";
}

export function canEditPrompts(user: Pick<User, "role">): boolean {
  return user.role === "owner" || user.role === "admin";
}

export function canViewPrompts(user: Pick<User, "role">): boolean {
  return user.role === "owner" || user.role === "admin";
}

export function canViewAudit(user: Pick<User, "role">): boolean {
  return user.role === "owner" || user.role === "admin";
}

export function canViewSettings(user: Pick<User, "role">): boolean {
  return user.role === "owner" || user.role === "admin";
}

export function canOverrideVerdict(user: Pick<User, "role">): boolean {
  return user.role === "owner" || user.role === "admin" || user.role === "editor";
}

export function canRunReview(user: Pick<User, "role">): boolean {
  return user.role !== "viewer" && user.role !== "writer";
}

/** Автор может запустить проверку своего сценария; редакторы и выше — любого. */
export function canTriggerReview(
  user: Pick<User, "role" | "id">,
  author_user_id: string,
): boolean {
  if (user.role === "viewer") return false;
  if (user.id === author_user_id) return true;
  return user.role === "owner" || user.role === "admin" || user.role === "editor";
}

export function canSeeAllSubmissions(user: Pick<User, "role">): boolean {
  return user.role !== "writer";
}

export function can(user: Pick<User, "role">, action: string): boolean {
  switch (action) {
    case "users.read":
    case "users.write":
      return canManageUsers(user);
    case "criteria.read":
    case "criteria.write":
      return canEditCriteria(user);
    case "prompts.read":
      return canViewPrompts(user);
    case "prompts.write":
      return canEditPrompts(user);
    case "audit.read":
      return canViewAudit(user);
    case "settings.read":
    case "settings.write":
      return canViewSettings(user);
    case "submission.read_any":
      return canSeeAllSubmissions(user);
    case "submission.review_actions":
      return canOverrideVerdict(user);
    case "submission.run_review":
      return canRunReview(user);
    default:
      return false;
  }
}
