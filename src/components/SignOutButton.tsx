"use client";

import { signOut } from "@/lib/actions/auth";

export default function SignOutButton() {
  return (
    <form action={signOut}>
      <button
        type="submit"
        className="text-sm text-white/70 hover:text-white cursor-pointer"
      >
        Sign out
      </button>
    </form>
  );
}
