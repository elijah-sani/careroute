"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import {
  PatientButton,
  PatientCard,
  patientInputClass,
  PatientPage,
  PatientSectionTitle,
  PatientTopBar,
} from "@/components/patient/PatientPrimitives";
import { createClient } from "@/lib/supabase/client";

function parseCommaSeparatedList(input: string) {
  return input
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export default function PatientOnboardingProfilePage() {
  const router = useRouter();
  const [bloodGroup, setBloodGroup] = useState("");
  const [allergies, setAllergies] = useState("");
  const [medications, setMedications] = useState("");
  const [pastConditions, setPastConditions] = useState("");
  const [emergencyContactName, setEmergencyContactName] = useState("");
  const [emergencyContactPhone, setEmergencyContactPhone] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function loadProfile() {
      const supabase = createClient();
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (!isMounted) {
        return;
      }

      if (userError || !user) {
        router.replace("/login");
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select(
          "blood_group, allergies, medications, past_conditions, emergency_contact_name, emergency_contact_phone",
        )
        .eq("id", user.id)
        .maybeSingle();

      if (!isMounted) {
        return;
      }

      if (profileError) {
        setError(profileError.message);
        setIsLoading(false);
        return;
      }

      if (profile) {
        setBloodGroup(profile.blood_group ?? "");
        setAllergies(profile.allergies.join(", "));
        setMedications(profile.medications.join(", "));
        setPastConditions(profile.past_conditions.join(", "));
        setEmergencyContactName(profile.emergency_contact_name ?? "");
        setEmergencyContactPhone(profile.emergency_contact_phone ?? "");
      }

      setIsLoading(false);
    }

    void loadProfile();

    return () => {
      isMounted = false;
    };
  }, [router]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const supabase = createClient();
    setError("");
    setIsSubmitting(true);

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      setError("Your session expired. Sign in again.");
      setIsSubmitting(false);
      return;
    }

    const { error: updateError } = await supabase
      .from("profiles")
      .update({
        blood_group: bloodGroup.trim() || null,
        allergies: parseCommaSeparatedList(allergies),
        medications: parseCommaSeparatedList(medications),
        past_conditions: parseCommaSeparatedList(pastConditions),
        emergency_contact_name: emergencyContactName.trim() || null,
        emergency_contact_phone: emergencyContactPhone.trim() || null,
        profile_complete: true,
      })
      .eq("id", user.id);

    if (updateError) {
      setError(updateError.message);
      setIsSubmitting(false);
      return;
    }

    router.replace("/");
    router.refresh();
  }

  function handleSkip() {
    router.replace("/");
    router.refresh();
  }

  if (isLoading) {
    return (
      <PatientPage>
        <div className="mx-auto w-full max-w-4xl space-y-5">
          <PatientTopBar
            title="Build your profile"
            subtitle="Loading your saved details."
            backHref="/"
          />
        </div>
      </PatientPage>
    );
  }

  const fields = [
    {
      label: "Blood group",
      value: bloodGroup,
      setValue: setBloodGroup,
      placeholder: "e.g. O+",
    },
    {
      label: "Allergies",
      value: allergies,
      setValue: setAllergies,
      placeholder: "e.g. peanuts, penicillin",
    },
    {
      label: "Medications",
      value: medications,
      setValue: setMedications,
      placeholder: "e.g. metformin, vitamin D",
    },
    {
      label: "Past conditions",
      value: pastConditions,
      setValue: setPastConditions,
      placeholder: "e.g. asthma, hypertension",
    },
    {
      label: "Emergency contact name",
      value: emergencyContactName,
      setValue: setEmergencyContactName,
      placeholder: "Full name",
    },
    {
      label: "Emergency contact phone",
      value: emergencyContactPhone,
      setValue: setEmergencyContactPhone,
      placeholder: "+234...",
    },
  ];

  return (
    <PatientPage>
      <div className="mx-auto w-full max-w-4xl space-y-5">
        <PatientTopBar
          title="Build your profile"
          subtitle="Add the details that make later handoff and treatment safer."
          backHref="/"
        />

        <PatientCard className="p-5 sm:p-6">
          <form className="space-y-4" onSubmit={handleSubmit}>
            {fields.map((field) => (
              <label key={field.label} className="block space-y-2">
                <PatientSectionTitle className="font-cr-body text-[14px] font-medium">
                  {field.label}
                </PatientSectionTitle>
                <input
                  type="text"
                  value={field.value}
                  onChange={(event) => field.setValue(event.target.value)}
                  className={patientInputClass()}
                  placeholder={field.placeholder}
                />
              </label>
            ))}

            {error ? (
              <div className="rounded-[16px] border border-cr-coral/25 bg-[#fff1ee] px-4 py-3 text-sm text-cr-coral">
                {error}
              </div>
            ) : null}

            <div className="flex flex-col gap-3 sm:flex-row">
              <PatientButton type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Saving..." : "Save profile"}
              </PatientButton>
              <PatientButton type="button" tone="secondary" onClick={handleSkip}>
                Skip for now
              </PatientButton>
            </div>
          </form>
        </PatientCard>
      </div>
    </PatientPage>
  );
}
