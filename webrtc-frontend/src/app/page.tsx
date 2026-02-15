"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const joinSchema = z.object({
  roomName: z
    .string()
    .min(1, "Room name is required")
    .max(50, "Room name must be at most 50 characters")
    .regex(
      /^[a-zA-Z0-9-_]+$/,
      "Only letters, numbers, hyphens, and underscores",
    ),
});

type JoinFormData = z.infer<typeof joinSchema>;

export default function HomePage() {
  const router = useRouter();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<JoinFormData>({
    resolver: zodResolver(joinSchema),
    defaultValues: { roomName: "" },
  });

  const onSubmit = (data: JoinFormData) => {
    router.push(`/room/${data.roomName}`);
  };

  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold tracking-tight">
            Video Call
          </CardTitle>
          <CardDescription>
            Enter a room name to start or join a call
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="roomName">Room Name</Label>
              <Input
                id="roomName"
                placeholder="e.g. my-room"
                autoComplete="off"
                {...register("roomName")}
              />
              {errors.roomName && (
                <p className="text-sm text-destructive">
                  {errors.roomName.message}
                </p>
              )}
            </div>
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              Join Room
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  );
}
