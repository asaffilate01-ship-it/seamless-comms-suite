export function service(request: Request, config: {
  identity: { url: string; key: string };
  targets: Record<string, { url: string; key: string }>;
  rpc: (name: "omni_course_v1" | "omni_course_space_v1" | "omni_delivery_v1", args: Record<string, unknown>) => Promise<unknown>;
}): Promise<Response>;
