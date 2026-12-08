import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const account = z.object({
  email: z.email(),
  password: z.string().min(8).max(128),
});
const patient = account.extend({
  full_name: z.string().trim().min(1).max(150),
});
const facility = account.extend({
  provider_name: z.string().trim().min(1).max(150),
  category: z.enum(["clinic", "laboratory", "pharmacy", "hospital"]),
  services: z.array(z.string().trim().min(1).max(80)).max(50),
  address: z.string().trim().min(1).max(400),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  phone: z.string().max(50).nullable(),
  whatsapp: z.string().max(50).nullable(),
});

export async function register(request: Request, role: "patient" | "provider") {
  const input = (role === "patient" ? patient : facility).safeParse(
    await request.json().catch(() => null),
  );
  if (!input.success)
    return Response.json(
      {
        error:
          "Check your account details. Passwords need at least eight characters.",
      },
      { status: 400 },
    );
  const { email, password, ...profile } = input.data;
  const client = await createClient();
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: { data: { ...profile, role } },
  });
  if (error)
    return Response.json(
      {
        error:
          "Registration could not be completed. Check your details or try signing in.",
      },
      { status: 400 },
    );
  return Response.json({ success: true, confirmEmail: !data.session });
}
