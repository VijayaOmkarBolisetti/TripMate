"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { signIn, useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCapabilities } from "@/hooks/use-capabilities";
import { api, errorMessage } from "@/lib/client/api";
import { loginSchema, registerSchema, type RegisterInput } from "@/lib/validation/auth";

/** Only allow same-site relative redirects after sign-in. */
function safeNext(value: string | null): string {
  return value && value.startsWith("/") && !value.startsWith("//") ? value : "/trips";
}

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const next = safeNext(useSearchParams().get("next"));
  const { data: capabilities } = useCapabilities();
  const [formError, setFormError] = useState<string | null>(null);
  const isRegister = mode === "register";
  const { status } = useSession();

  // Already signed in (a valid session, not just a cookie): skip the form.
  useEffect(() => {
    if (status === "authenticated") window.location.replace(next);
  }, [status, next]);

  const form = useForm<RegisterInput>({
    // Sign-in validates email and password only; the unused name field is stripped by the schema.
    resolver: zodResolver(isRegister ? registerSchema : loginSchema) as never,
    defaultValues: { name: "", email: "", password: "" },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      if (isRegister) await api("/api/register", { method: "POST", body: values });
      const result = await signIn("credentials", { email: values.email, password: values.password, redirect: false });
      if (!result || result.error) {
        setFormError(isRegister ? "Your account was created, but sign-in failed. Please sign in." : "That email and password do not match an account.");
        return;
      }
      toast.success(isRegister ? "Welcome to TripMate" : "Signed in");
      // A full page load, not a client-side push: while signed out the router has already cached
      // "protected page -> redirect to /login", and reusing that would bounce a fresh sign-up back to sign-in.
      window.location.assign(next);
    } catch (error) {
      setFormError(errorMessage(error));
    }
  });

  return (
    <div>
      <h1 className="text-3xl font-semibold">{isRegister ? "Create your account" : "Welcome back"}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{isRegister ? "Save trips, track budgets and share itineraries." : "Sign in to see your trips."}</p>

      <form onSubmit={onSubmit} className="mt-8 space-y-4" noValidate>
        {isRegister ? (
          <div className="space-y-1.5">
            <Label htmlFor="name">Name</Label>
            <Input id="name" autoComplete="name" className="h-10" aria-invalid={Boolean(errors.name)} {...form.register("name")} />
            {errors.name ? <p className="text-xs text-destructive">{errors.name.message}</p> : null}
          </div>
        ) : null}
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" className="h-10" aria-invalid={Boolean(errors.email)} {...form.register("email")} />
          {errors.email ? <p className="text-xs text-destructive">{errors.email.message}</p> : null}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input id="password" type="password" autoComplete={isRegister ? "new-password" : "current-password"} className="h-10" aria-invalid={Boolean(errors.password)} {...form.register("password")} />
          {errors.password ? <p className="text-xs text-destructive">{errors.password.message}</p> : isRegister ? <p className="text-xs text-muted-foreground">At least 8 characters.</p> : null}
        </div>

        {formError ? (
          <p role="alert" className="rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            {formError}
          </p>
        ) : null}

        <Button type="submit" size="lg" className="h-10 w-full" disabled={isSubmitting}>
          {isSubmitting ? <Loader2 className="animate-spin" /> : null}
          {isRegister ? "Create account" : "Sign in"}
        </Button>
      </form>

      {capabilities?.googleSignIn ? (
        <>
          <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
          </div>
          <Button type="button" variant="outline" size="lg" className="h-10 w-full" onClick={() => signIn("google", { callbackUrl: next })}>
            Continue with Google
          </Button>
        </>
      ) : null}

      <p className="mt-8 text-sm text-muted-foreground">
        {isRegister ? "Already have an account? " : "New to TripMate? "}
        <Link href={`${isRegister ? "/login" : "/register"}?next=${encodeURIComponent(next)}`} className="font-medium text-primary hover:underline">
          {isRegister ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </div>
  );
}
