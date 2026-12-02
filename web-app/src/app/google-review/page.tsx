import { redirect } from "next/navigation";

export default function GoogleReviewRedirectPage() {
  redirect("/socmed?channel=google-review");
}
