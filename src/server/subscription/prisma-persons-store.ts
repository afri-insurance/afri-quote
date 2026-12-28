import "server-only";

import { prisma } from "@/lib/prisma";

import type { PersonsStore } from "./save-persons";
import { statusCodeOf, statusIdOf } from "./statuses";

/** Persons store backed by the database. */
export const prismaPersonsStore: PersonsStore = {
  async findOwnedSubscription(subscriptionId, userId) {
    // Filtering on userId here is the ownership check.
    const subscription = await prisma.subscription.findFirst({
      where: { id: subscriptionId, userId },
      select: { productId: true, quoteSelection: true, statusId: true },
    });
    if (!subscription) {
      return null;
    }
    return {
      productId: subscription.productId,
      selection: subscription.quoteSelection,
      status: statusCodeOf(subscription.statusId),
    };
  },

  async replacePersons(update) {
    const fromId = statusIdOf(update.from);
    const toId = statusIdOf(update.to);

    return prisma.$transaction(async (tx) => {
      // Only if the subscription is still this user's and still `from`.
      const updated = await tx.subscription.updateMany({
        where: {
          id: update.subscriptionId,
          userId: update.userId,
          statusId: fromId,
        },
        data: { statusId: toId },
      });
      if (updated.count !== 1) {
        return false;
      }

      await tx.subscriptionPerson.deleteMany({
        where: { subscriptionId: update.subscriptionId },
      });
      await tx.subscriptionPerson.createMany({
        data: update.persons.map((person) => ({
          subscriptionId: update.subscriptionId,
          role: person.role,
          firstName: person.firstName,
          lastName: person.lastName,
          birthDate: person.birthDate,
          birthPlace: person.birthPlace,
          phone: person.phone,
          idDocumentNumber: person.idDocumentNumber,
          taxId: person.taxId,
          address: person.address,
          occupation: person.occupation,
        })),
      });

      await tx.subscriptionBeneficiary.deleteMany({
        where: { subscriptionId: update.subscriptionId },
      });
      await tx.subscriptionBeneficiary.createMany({
        data: update.beneficiaries.map((beneficiary, index) => ({
          subscriptionId: update.subscriptionId,
          position: index + 1,
          fullName: beneficiary.fullName,
          relationship: beneficiary.relationship,
          sharePercent: beneficiary.sharePercent,
        })),
      });

      if (fromId !== toId) {
        await tx.subscriptionStatusHistory.create({
          data: {
            subscriptionId: update.subscriptionId,
            fromStatusId: fromId,
            toStatusId: toId,
            reason: "Insured persons saved",
          },
        });
      }
      return true;
    });
  },
};