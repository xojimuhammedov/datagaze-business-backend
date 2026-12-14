-- CreateIndex
CREATE UNIQUE INDEX "Signal_kind_employeeId_date_key" ON "Signal"("kind", "employeeId", "date");
