import { createHash, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";

import { describeError } from "@/server/travel/describe-error";
import { findUnfinishedTravelOrderIds } from "@/server/travel/prisma-travel-order-process-store";
import { advanceTravelOrder, notifyTravelOrder } from "@/server/travel/process-travel-order";
import { recoverTravelOrders } from "@/server/travel/recover-travel-orders";
import { travelOrderDependencies } from "@/server/travel/travel-order-service";

/** Longest run allowed by the host, in seconds. */
export const maxDuration = 120;
/** No new order is started after this time. */
const START_LIMIT_MS = 50_000;
const MAX_ORDERS = 25;

function sha256(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** Only the scheduler knows CRON_SECRET. Without it, the route is closed. */
function isScheduler(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  const received = request.headers.get("authorization");
  if (!secret || !received) return false;
  return timingSafeEqual(sha256(received), sha256(`Bearer ${secret}`));
}

/** Called every few minutes by the scheduler to finish the orders left open. */
export async function GET(request: Request) {
  if (!isScheduler(request)) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const startedAt = Date.now();
  try {
    const result = await recoverTravelOrders({
      findUnfinishedOrderIds: () => findUnfinishedTravelOrderIds(MAX_ORDERS),
      advance: (orderId) => advanceTravelOrder(travelOrderDependencies, orderId),
      notify: (orderId) => notifyTravelOrder(travelOrderDependencies, orderId),
      hasTimeLeft: () => Date.now() - startedAt < START_LIMIT_MS,
      logError: (message) => console.error(message),
    });
    return NextResponse.json(result);
  } catch (error) {
    console.error(`[travel] The recovery could not read the orders. ${describeError(error)}`);
    return NextResponse.json({ message: "Unavailable" }, { status: 503 });
  }
}
