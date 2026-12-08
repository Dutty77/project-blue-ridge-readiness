import { ProfileForm } from "@/components/profile-form";
import { NotForUsList } from "@/components/not-for-us";

export default function Page() {
  return (
    <div>
      <h1 className="font-display text-5xl">Tell us about your household</h1>
      <p className="mt-2 text-lg">
        Any signed-in member of this house can update this. It is saved for the whole household,
        with the name and time of the last edit.
      </p>
      <div className="mt-6">
        <ProfileForm />
      </div>
      <div id="not-for-us" className="scroll-mt-28">
        <NotForUsList alwaysShow />
      </div>
    </div>
  );
}
