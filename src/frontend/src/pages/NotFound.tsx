import { Compass } from "lucide-react";
import { useNavigate } from "react-router";
import { MobileBar } from "../components/AppShell";
import { Button, EmptyState } from "../components/ui";

export function NotFound() {
  const navigate = useNavigate();
  return (
    <>
      <MobileBar title="Not found" />
      <div className="flex flex-1 items-center justify-center">
        <EmptyState
          icon={<Compass className="size-5" />}
          title="Nothing here"
          action={
            <Button variant="primary" onClick={() => navigate("/inbox")}>
              Go to inbox
            </Button>
          }
        >
          This page doesn't exist. It may have been moved or deleted.
        </EmptyState>
      </div>
    </>
  );
}
