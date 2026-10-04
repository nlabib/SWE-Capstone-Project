import Link from "next/link";

// Spot in the top bar for the signed-in user and sign-out. The "Login and
// roles" work owns auth: it replaces this placeholder with the user's name,
// role and a sign-out button. Keep the export name so the layout needn't change.
export function AccountMenu() {
  return (
    <Link
      href="/login"
      className="rounded-lg border border-line bg-white px-3 py-1.5 text-sm font-medium hover:bg-zinc-50"
    >
      Sign in
    </Link>
  );
}
