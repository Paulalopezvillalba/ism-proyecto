import React, { useMemo } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { useUserLoans } from "../hooks/useUserLoans";
import { useAllLoans } from "../hooks/useAllLoans";
import type { LoanWithItem } from "../types/loan";
import { getLoanStatus, isLoanActive } from "../utils/loans";
import { formatDate } from "../utils/dates";
import { Colors, Spacing, Typography } from "../theme";

import ItemImage from "./ItemImage";

type PreviewLoan = LoanWithItem & {
  userName?: string;
};

type Props = {
  isAdmin: boolean;
  userId?: string;
  onSeeAll: () => void;
  onOpenItem: (itemId: string) => void;
};

type PreviewListProps = {
  loans: PreviewLoan[];
  loading: boolean;
  error: boolean;
  isAdmin: boolean;
  onSeeAll: () => void;
  onOpenItem: (itemId: string) => void;
};

function getStatusColor(status: string): string {
  if (status === "OVERDUE") return Colors.error;
  if (status === "LATE" || status === "DUE_TODAY") return Colors.warning;
  return Colors.primary;
}

function PreviewList({
  loans,
  loading,
  error,
  isAdmin,
  onSeeAll,
  onOpenItem,
}: PreviewListProps) {
  const activeLoans = useMemo(
    () =>
      loans
        .filter(isLoanActive)
        .sort(
          (a, b) =>
            a.limit_date.toMillis() - b.limit_date.toMillis()
        ),
    [loans]
  );

  const previewLoans = activeLoans.slice(0, 3);

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={styles.title}>
          {isAdmin ? "Préstamos activos" : "Mis préstamos activos"}
        </Text>

        {activeLoans.length > 0 && (
          <TouchableOpacity onPress={onSeeAll}>
            <Text style={styles.seeAll}>Ver todos</Text>
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.stateCard}>
          <ActivityIndicator size="small" color={Colors.primary} />
          <Text style={styles.stateText}>Cargando préstamos...</Text>
        </View>
      ) : error ? (
        <View style={styles.stateCard}>
          <Text style={styles.errorText}>
            No se han podido cargar los préstamos.
          </Text>
        </View>
      ) : previewLoans.length === 0 ? (
        <View style={styles.stateCard}>
          <Ionicons
            name="checkmark-circle-outline"
            size={34}
            color={Colors.success}
          />
          <Text style={styles.emptyTitle}>
            {isAdmin
              ? "No hay préstamos activos"
              : "No tienes préstamos activos"}
          </Text>
          <Text style={styles.stateText}>
            {isAdmin
              ? "Los préstamos realizados aparecerán aquí."
              : "Cuando solicites un artículo, aparecerá aquí."}
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {previewLoans.map((loan) => {
            const { status, detail } = getLoanStatus(loan);
            const color = getStatusColor(status);

            return (
              <TouchableOpacity
                key={loan.id}
                style={styles.loanRow}
                onPress={() => onOpenItem(loan.id_item)}
                activeOpacity={0.75}
              >
                <View style={styles.itemIcon}>
                  {loan.item ? (
                    <ItemImage
                      uri={loan.item.photo}
                      type={loan.item.type}
                      style={styles.itemPhoto}
                      iconSize={18}
                    />
                  ) : (
                    <Ionicons
                      name="cube-outline"
                      size={20}
                      color={Colors.primary}
                    />
                  )}
                </View>

                <View style={styles.loanInfo}>
                  <Text style={styles.itemName} numberOfLines={1}>
                    {loan.item?.name ?? "Artículo eliminado"}
                  </Text>

                  {isAdmin && loan.userName && (
                    <Text style={styles.userName} numberOfLines={1}>
                      {loan.userName}
                    </Text>
                  )}

                  <Text style={styles.loanMeta} numberOfLines={1}>
                    Límite: {formatDate(loan.limit_date.toDate())}
                  </Text>

                  <Text style={[styles.statusText, { color }]}>
                    {detail}
                  </Text>
                </View>

                <Ionicons
                  name="chevron-forward"
                  size={20}
                  color={Colors.textSecondary}
                />
              </TouchableOpacity>
            );
          })}

          {activeLoans.length > 3 && (
            <TouchableOpacity
              style={styles.moreButton}
              onPress={onSeeAll}
            >
              <Text style={styles.moreText}>
                Ver {activeLoans.length - 3}{" "}
                {activeLoans.length - 3 === 1
                  ? "préstamo más"
                  : "préstamos más"}
              </Text>
              <Ionicons
                name="arrow-forward"
                size={16}
                color={Colors.primary}
              />
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}

function UserLoansPreview({
  userId,
  onSeeAll,
  onOpenItem,
}: Omit<Props, "isAdmin">) {
  const { loans, loading, error } = useUserLoans(userId);

  return (
    <PreviewList
      loans={loans}
      loading={loading}
      error={error}
      isAdmin={false}
      onSeeAll={onSeeAll}
      onOpenItem={onOpenItem}
    />
  );
}

function AdminLoansPreview({
  onSeeAll,
  onOpenItem,
}: Pick<Props, "onSeeAll" | "onOpenItem">) {
  const { loans, loading, error } = useAllLoans();

  return (
    <PreviewList
      loans={loans}
      loading={loading}
      error={error}
      isAdmin
      onSeeAll={onSeeAll}
      onOpenItem={onOpenItem}
    />
  );
}

export default function ActiveLoansPreview({
  isAdmin,
  userId,
  onSeeAll,
  onOpenItem,
}: Props) {
  if (isAdmin) {
    return (
      <AdminLoansPreview
        onSeeAll={onSeeAll}
        onOpenItem={onOpenItem}
      />
    );
  }

  return (
    <UserLoansPreview
      userId={userId}
      onSeeAll={onSeeAll}
      onOpenItem={onOpenItem}
    />
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: Spacing.lg,
  },

  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.md,
  },

  title: {
    ...Typography.subheading,
    color: Colors.primaryDark,
    fontSize: 16,
  },

  seeAll: {
    ...Typography.small,
    color: Colors.primary,
    fontFamily: Typography.button.fontFamily,
  },

  list: {
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusMedium,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: "hidden",
  },

  loanRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },

  itemIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: Colors.backgroundLight,
    justifyContent: "center",
    alignItems: "center",
    marginRight: Spacing.md,
    overflow: "hidden",
  },

  itemPhoto: {
    width: 46,
    height: 46,
    borderRadius: 23,
  },

  loanInfo: {
    flex: 1,
    marginRight: Spacing.sm,
  },

  itemName: {
    ...Typography.subheading,
    color: Colors.primaryDark,
    fontSize: 15,
  },

  userName: {
    ...Typography.small,
    color: Colors.textSecondary,
    marginTop: 2,
  },

  loanMeta: {
    ...Typography.small,
    color: Colors.textSecondary,
    marginTop: 2,
  },

  statusText: {
    ...Typography.small,
    fontFamily: Typography.button.fontFamily,
    marginTop: 2,
  },

  moreButton: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.sm,
    gap: Spacing.xs,
  },

  moreText: {
    ...Typography.small,
    color: Colors.primary,
    fontFamily: Typography.button.fontFamily,
  },

  stateCard: {
    alignItems: "center",
    backgroundColor: Colors.surface,
    borderRadius: Spacing.radiusMedium,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
  },

  emptyTitle: {
    ...Typography.subheading,
    color: Colors.primaryDark,
    fontSize: 15,
    marginTop: Spacing.sm,
  },

  stateText: {
    ...Typography.small,
    color: Colors.textSecondary,
    textAlign: "center",
    marginTop: Spacing.xs,
  },

  errorText: {
    ...Typography.small,
    color: Colors.error,
    textAlign: "center",
  },
});