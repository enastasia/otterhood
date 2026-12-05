import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CabinetNav } from "@/components/layout/CabinetNav";
import { InterestsEditor } from "@/components/profile/InterestsEditor";
import { ProfileForm } from "@/components/profile/ProfileForm";
import { formatKyiv } from "@/lib/dates";
import { getCurrentUser } from "@/server/auth";
import { listCategories } from "@/server/categories/service";
import { unreadCount } from "@/server/notifications/service";
import { getProfile } from "@/server/users/service";

export const metadata: Metadata = { title: "Мій профіль — Otterhood" };

export default async function MePage() {
  const user = await getCurrentUser();
  if (!user || user.status !== "ACTIVE") redirect("/login?next=/me");
  const [profile, categories, unread] = await Promise.all([
    getProfile(user),
    listCategories(),
    unreadCount(user),
  ]);
  const stats = [
    ["Відвідано подій", profile.stats.attended],
    ["Попереду", profile.stats.upcoming],
    ["Організовано", profile.stats.organized],
  ] as const;

  return (
    <div className="mx-auto flex w-full max-w-[1240px] flex-wrap items-start gap-8 px-8 pt-10 pb-[72px]">
      <div className="flex max-w-[300px] flex-[1_1_260px] flex-col gap-4">
        <div className="bg-surface border-line flex flex-col items-center gap-2 rounded-3xl border p-6 text-center">
          <span
            aria-hidden="true"
            className="bg-cat-slate font-heading flex size-20 items-center justify-center rounded-full text-2xl font-bold"
          >
            {profile.firstName.charAt(0)}
            {profile.lastName.charAt(0)}
          </span>
          <span className="font-heading text-lg font-semibold">
            {profile.firstName} {profile.lastName}
          </span>
          <span className="text-ink-muted text-sm">
            З нами з {formatKyiv(profile.createdAt, "MMMM yyyy")}
          </span>
        </div>
        <CabinetNav active="profile" unread={unread} />
      </div>

      <main className="flex min-w-0 flex-[999_1_560px] flex-col gap-6">
        <h1 className="text-[36px] font-bold">Профіль</h1>
        <div className="grid grid-cols-3 gap-4">
          {stats.map(([label, value]) => (
            <div
              key={label}
              className="bg-surface border-line rounded-[20px] border p-[18px]"
            >
              <div className="text-ink-muted text-sm font-semibold">
                {label}
              </div>
              <div className="font-heading text-[26px] font-bold">{value}</div>
            </div>
          ))}
        </div>
        <ProfileForm
          initial={{
            firstName: profile.firstName,
            lastName: profile.lastName,
            email: profile.email,
            phone: profile.phone ?? "",
            telegram: profile.telegram ?? "",
          }}
        />
        <section className="bg-surface border-line flex flex-col gap-4 rounded-3xl border p-7">
          <h2 className="text-xl font-semibold">Інтереси</h2>
          <InterestsEditor
            categories={categories}
            initial={profile.interestIds}
          />
        </section>
      </main>
    </div>
  );
}
