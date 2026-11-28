export type CurrentUser = {
  id: string;
  role: "USER" | "ADMIN";
  status: "ACTIVE" | "BLOCKED";
};
