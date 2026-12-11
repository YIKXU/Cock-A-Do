import { createClient } from "@supabase/supabase-js";
import type { Backend, Project, ProjectSummary } from "./types";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const supabase = url && key ? createClient(url, key) : null;
async function rpc<T>(name: string, params = {}): Promise<T> {
  if (!supabase)
    throw new Error(
      "Cloud sign-in is not configured. You can still try the local demo.",
    );
  const { data, error } = await supabase.rpc(name, params);
  if (error) throw new Error(error.message);
  return data as T;
}
export const cloudBackend: Backend = {
  notificationConfig: () => rpc("workspace_notification_config"),
  pushDevice: (action, subscription) =>
    rpc("workspace_push_device", {
      p_action: action,
      p_subscription: subscription,
    }),
  preferences: (value) =>
    rpc("workspace_preferences", { p_value: value ?? null }),
  list: () => rpc<ProjectSummary[]>("workspace_list"),
  get: (id) => rpc<Project>("workspace_snapshot", { p_id: id }),
  create: (name, due, memberName, course = "") =>
    rpc<Project>("workspace_create", {
      p_name: name,
      p_due: due,
      p_member_name: memberName,
      p_course: course,
    }),
  join: (code, memberName) =>
    rpc<Project>("workspace_join", { p_code: code, p_member_name: memberName }),
  command: (project, action, payload = {}) =>
    rpc<Project>("workspace_command", {
      p_id: project.id,
      p_revision: project.revision,
      p_action: action,
      p_payload: payload,
    }),
};
