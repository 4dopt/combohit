"use client";

import { useActionState } from "react";
import { ArrowRight, Building2, Loader2 } from "lucide-react";
import {
  createOrganizationAction,
  type AuthFormState,
} from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const initialState: AuthFormState = {};

export function OnboardingForm({ defaultName = "" }: { defaultName?: string }) {
  const [state, formAction, isPending] = useActionState(
    createOrganizationAction,
    initialState
  );

  return (
    <Card className="border-zinc-200 shadow-xs">
      <CardHeader className="space-y-1.5">
        <div className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-zinc-50 text-zinc-900 mb-1">
          <Building2 className="h-4 w-4" />
        </div>
        <CardTitle className="text-xl tracking-tight">
          Initialize Your Organization
        </CardTitle>
        <CardDescription>
          Create an isolated tenant workspace for your applications, databases,
          and custom domain mailboxes.
        </CardDescription>
      </CardHeader>

      <form action={formAction}>
        <CardContent className="space-y-4">
          {state.error && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700"
            >
              {state.error}
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="name">Organization / Client Name</Label>
            <Input
              id="name"
              name="name"
              type="text"
              defaultValue={defaultName}
              placeholder="e.g. Northstar Digital LLC"
              minLength={2}
              maxLength={80}
              required
            />
            <p className="text-xs text-zinc-500">
              Your workspace starts in <span className="font-medium">Launch</span>{" "}
              configuration and unlocks active provisioning immediately upon
              subscription checkout.
            </p>
          </div>
        </CardContent>

        <CardFooter>
          <Button type="submit" className="w-full" disabled={isPending}>
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Provisioning workspace...
              </>
            ) : (
              <>
                Create Workspace &amp; Enter Console
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
