"use client";

import { RouteError } from "@/components/states/RouteError";

export default function SiteError(props: {
  error: unknown;
  retry: () => void;
}) {
  return <RouteError {...props} />;
}
