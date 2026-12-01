import type { Metadata } from "next";
import LoginForm from "@/components/LoginForm";

export const metadata: Metadata = {
  title: "Sign in | Pre-Legal",
};

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-slate-100 p-4">
      <LoginForm />
    </main>
  );
}
