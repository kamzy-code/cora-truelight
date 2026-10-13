import { Suspense } from "react";
import { LoginForm } from "@/src/components/admin/LoginForm";

export const metadata = { title: "Sign in — CORA admin" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 px-4">
      <div className="text-center">
        <h1 className="text-xl font-semibold tracking-tight">CORA admin</h1>
        <p className="text-sm text-muted">Sign in to manage CORA</p>
      </div>
      <Suspense>
        <LoginForm />
      </Suspense>
    </main>
  );
}
