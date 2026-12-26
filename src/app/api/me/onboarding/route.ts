import { body, json, route } from "@/lib/api";
import { act, currentProgress, onboardingAction } from "@/lib/onboarding";

/** The signed-in user's progress in the getting-started programme. */
export const GET = route("user", async (_req, user) => json(await currentProgress(user)));

export const POST = route("user", async (req, user) => json(await act(user, await body(req, onboardingAction))));
