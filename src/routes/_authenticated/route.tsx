import {rememberWorkspace} from "@/components/app/return-path";
import { screenPreset } from "@/modules/screens/sources";
import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      if (location.pathname === "/app/connected-operations" && screenPreset("#" + location.hash))
        throw redirect({ to: "/auth", hash: location.hash });
      rememberWorkspace(location.pathname);
      throw redirect({ to: "/auth" });
    }
    return { user: data.user };
  },
  component: () => <Outlet />,
});
