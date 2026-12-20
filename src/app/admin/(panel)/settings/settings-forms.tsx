"use client";

import { useState } from "react";
import { ActionButton, ActionForm, Dialog, FormField, SubmitButton } from "@/components/forms";
import { Badge, Button, Checkbox, Input, Select, Textarea } from "@/components/ui";
import { DAY_NAMES_CLIENT } from "./days";
import { changeMyPasswordAction, createAccountAction, resetPasswordAction, saveHoursAction, saveSettingsAction, updateAccountAction } from "./actions";

type S = Record<string, unknown> & {
  openingHours: { day: number; open: string; close: string; closed: boolean }[];
  pgAmenities: string[];
};
type Account = { id: string; name: string; email: string; role: string; isActive: boolean; lastLogin: string };

const v = (s: S, k: string) => (s[k] === null || s[k] === undefined ? "" : String(s[k]));

function Card({ title, children, desc }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-paper p-5 sm:p-6">
      <h2 className="text-[16px] font-bold">{title}</h2>
      {desc ? <p className="mt-0.5 text-[13px] text-muted">{desc}</p> : null}
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Section({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <ActionForm action={saveSettingsAction} reset={false} className="grid gap-4 sm:grid-cols-2">
      <input type="hidden" name="section" value={name} />
      {children}
      <div className="sm:col-span-2">
        <SubmitButton>Save</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function SettingsForms({ tab, s, accounts, meId, customers }: { tab: string; s: S; accounts: Account[]; meId: string; customers: number }) {
  if (tab === "contact")
    return (
      <Card title="Contact & location" desc="Shown in the header, footer, Visit section and buttons.">
        <Section name="contact">
          <FormField name="phonePrimary" label="Main phone (BK's Kitchen)"><Input name="phonePrimary" defaultValue={v(s, "phonePrimary")} /></FormField>
          <FormField name="phoneSecondary" label="Second phone (BK's Hotel)"><Input name="phoneSecondary" defaultValue={v(s, "phoneSecondary")} /></FormField>
          <FormField name="phoneTertiary" label="Third phone"><Input name="phoneTertiary" defaultValue={v(s, "phoneTertiary")} /></FormField>
          <FormField name="whatsapp" label="WhatsApp number"><Input name="whatsapp" defaultValue={v(s, "whatsapp")} /></FormField>
          <FormField name="email" label="Email"><Input name="email" type="email" defaultValue={v(s, "email")} /></FormField>
          <FormField name="pincode" label="PIN code"><Input name="pincode" defaultValue={v(s, "pincode")} /></FormField>
          <FormField name="addressLine" label="Address" className="sm:col-span-2"><Input name="addressLine" defaultValue={v(s, "addressLine")} /></FormField>
          <FormField name="city" label="City"><Input name="city" defaultValue={v(s, "city")} /></FormField>
          <FormField name="mapsEmbedQuery" label="Map search text" hint="What the embedded map searches for"><Input name="mapsEmbedQuery" defaultValue={v(s, "mapsEmbedQuery")} /></FormField>
          <FormField name="mapsUrl" label="Google Maps link (Directions button)" className="sm:col-span-2" hint="Open your listing in Google Maps → Share → copy link"><Input name="mapsUrl" defaultValue={v(s, "mapsUrl")} /></FormField>
          <FormField name="instagramUrl" label="Instagram"><Input name="instagramUrl" defaultValue={v(s, "instagramUrl")} /></FormField>
          <FormField name="facebookUrl" label="Facebook"><Input name="facebookUrl" defaultValue={v(s, "facebookUrl")} /></FormField>
          <FormField name="youtubeUrl" label="YouTube"><Input name="youtubeUrl" defaultValue={v(s, "youtubeUrl")} /></FormField>
        </Section>
      </Card>
    );

  if (tab === "hours")
    return (
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Opening hours" desc="Drives the “Open now” badge and the hours table.">
          <ActionForm action={saveHoursAction} reset={false} className="space-y-2">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => {
              const h = s.openingHours.find((x) => x.day === d) ?? { day: d, open: "07:00", close: "23:00", closed: false };
              return <HoursRow key={d} d={d} h={h} />;
            })}
            <FormField name="note" label="Note under the hours">
              <Input name="note" defaultValue={v(s, "hoursNote")} />
            </FormField>
            <SubmitButton>Save hours</SubmitButton>
          </ActionForm>
        </Card>
        <Card title="Online ordering & reservations" desc="Switch these off on busy days or holidays.">
          <Section name="service">
            <Checkbox name="orderingEnabled" defaultChecked={!!s.orderingEnabled} label="Accept online orders" className="sm:col-span-2" />
            <Checkbox name="bookingEnabled" defaultChecked={!!s.bookingEnabled} label="Accept table reservations" className="sm:col-span-2" />
            <FormField name="deliveryNote" label="Delivery note" className="sm:col-span-2"><Input name="deliveryNote" defaultValue={v(s, "deliveryNote")} /></FormField>
            <input type="hidden" name="hoursNote" value={v(s, "hoursNote")} />
          </Section>
        </Card>
      </div>
    );

  if (tab === "content")
    return (
      <Card title="Website text" desc="Headlines and paragraphs on the public website.">
        <Section name="content">
          <FormField name="heroHeadline" label="Hero headline" className="sm:col-span-2" hint="The last word is shown in italic colour"><Input name="heroHeadline" defaultValue={v(s, "heroHeadline")} /></FormField>
          <FormField name="heroSubtext" label="Hero text" className="sm:col-span-2"><Textarea name="heroSubtext" rows={2} defaultValue={v(s, "heroSubtext")} /></FormField>
          <FormField name="promiseLine" label="Promise line" className="sm:col-span-2"><Input name="promiseLine" defaultValue={v(s, "promiseLine")} /></FormField>
          <FormField name="aboutTitle" label="Story title" className="sm:col-span-2"><Input name="aboutTitle" defaultValue={v(s, "aboutTitle")} /></FormField>
          <FormField name="aboutText" label="Our story" className="sm:col-span-2"><Textarea name="aboutText" rows={4} defaultValue={v(s, "aboutText")} /></FormField>
          <FormField name="mission" label="Mission" className="sm:col-span-2"><Textarea name="mission" rows={2} defaultValue={v(s, "mission")} /></FormField>
          <FormField name="messIntro" label="Mess introduction" className="sm:col-span-2"><Textarea name="messIntro" rows={2} defaultValue={v(s, "messIntro")} /></FormField>
          <FormField name="messTimings" label="Mess timings" className="sm:col-span-2"><Input name="messTimings" defaultValue={v(s, "messTimings")} /></FormField>
          <FormField name="messRules" label="Mess rules" className="sm:col-span-2"><Textarea name="messRules" rows={2} defaultValue={v(s, "messRules")} /></FormField>
          <FormField name="pgIntro" label="PG introduction" className="sm:col-span-2"><Textarea name="pgIntro" rows={2} defaultValue={v(s, "pgIntro")} /></FormField>
          <FormField name="pgAmenities" label="PG facilities (one per line)" className="sm:col-span-2"><Textarea name="pgAmenities" rows={6} defaultValue={s.pgAmenities.join("\n")} /></FormField>
        </Section>
      </Card>
    );

  if (tab === "payroll")
    return (
      <Card title="Staff & payroll rules" desc="Used for attendance (late marks, hours) and to calculate the monthly statement on the Payroll page. You always record what you actually pay. These rules are not legal advice — set them to match your own practice.">
        <Section name="payroll">
          <FormField name="payrollMonthlyBasis" label="Daily rate for monthly salaries">
            <Select name="payrollMonthlyBasis" defaultValue={v(s, "payrollMonthlyBasis")}>
              <option value="CALENDAR_DAYS">Salary ÷ days in that month</option>
              <option value="FIXED_30">Salary ÷ 30</option>
              <option value="FIXED_26">Salary ÷ 26 working days</option>
            </Select>
          </FormField>
          <FormField name="payrollHalfDayFactor" label="A half-day counts as" hint="0.5 = half a day's pay">
            <Input name="payrollHalfDayFactor" type="number" step="0.05" min="0" max="1" defaultValue={v(s, "payrollHalfDayFactor")} />
          </FormField>
          <Checkbox name="payrollPaidLeave" defaultChecked={!!s.payrollPaidLeave} label="Leave days are paid" />
          <Checkbox name="payrollHolidayPaid" defaultChecked={!!s.payrollHolidayPaid} label="Holidays & weekly offs are paid" />
          <Checkbox name="payrollProrateAbsences" defaultChecked={!!s.payrollProrateAbsences} label="Reduce monthly salaries for unpaid days (absences). Off = full salary regardless of absences." className="sm:col-span-2" />
          <FormField name="shiftStart" label="Default shift start" hint="Per-person shift start overrides this">
            <Input name="shiftStart" type="time" defaultValue={v(s, "shiftStart")} />
          </FormField>
          <FormField name="lateGraceMinutes" label="Late after (minutes of grace)">
            <Input name="lateGraceMinutes" type="number" min="0" max="240" defaultValue={v(s, "lateGraceMinutes")} />
          </FormField>
          <FormField name="standardShiftHours" label="Standard working hours per day" hint="Hours beyond this count as overtime">
            <Input name="standardShiftHours" type="number" step="0.5" min="1" max="16" defaultValue={v(s, "standardShiftHours")} />
          </FormField>
          <FormField name="overtimeRateMultiplier" label="Overtime rate" hint="1 = normal hourly rate, 1.5 = time-and-a-half">
            <Input name="overtimeRateMultiplier" type="number" step="0.25" min="1" max="3" defaultValue={v(s, "overtimeRateMultiplier")} />
          </FormField>
          <Checkbox name="overtimeEnabled" defaultChecked={!!s.overtimeEnabled} label="Pay overtime automatically from attendance hours" className="sm:col-span-2" />
        </Section>
      </Card>
    );

  if (tab === "operations")
    return (
      <Card title="Orders, tax & stock" desc="Tax applies to new orders only. Stock is deducted from dish recipes once, when an order reaches the chosen stage, and put back if a cancelled order's food wasn't made.">
        <Section name="operations">
          <FormField name="taxPercent" label="GST / tax %" hint="0 = no tax line">
            <Input name="taxPercent" type="number" step="0.01" min="0" max="28" defaultValue={v(s, "taxPercent")} />
          </FormField>
          <Checkbox name="taxInclusive" defaultChecked={!!s.taxInclusive} label="Menu prices already include tax" className="sm:col-span-2" />
          <FormField name="stockDeductStage" label="Deduct ingredients when an order is">
            <Select name="stockDeductStage" defaultValue={v(s, "stockDeductStage")}>
              <option value="CONFIRMED">Confirmed</option>
              <option value="PREPARING">Being prepared</option>
              <option value="COMPLETED">Completed</option>
            </Select>
          </FormField>
          <FormField name="orderPendingAlertMinutes" label="Alert when a new order waits (minutes)">
            <Input name="orderPendingAlertMinutes" type="number" min="1" max="600" defaultValue={v(s, "orderPendingAlertMinutes")} />
          </FormField>
          <FormField name="consumptionWindowDays" label="Average usage over (days)" hint="Rolling window for days-remaining">
            <Input name="consumptionWindowDays" type="number" min="3" max="90" defaultValue={v(s, "consumptionWindowDays")} />
          </FormField>
          <FormField name="stockAlertDays" label="Low-stock alert when fewer than (days) left">
            <Input name="stockAlertDays" type="number" min="0" max="60" defaultValue={v(s, "stockAlertDays")} />
          </FormField>
          <FormField name="reorderCoverDays" label="Re-order enough for (days)">
            <Input name="reorderCoverDays" type="number" min="1" max="90" defaultValue={v(s, "reorderCoverDays")} />
          </FormField>
          <FormField name="expiryAlertDays" label="Expiry alert (days before)">
            <Input name="expiryAlertDays" type="number" min="0" max="60" defaultValue={v(s, "expiryAlertDays")} />
          </FormField>
        </Section>
      </Card>
    );

  if (tab === "terms")
    return (
      <Card title="Mess & PG terms" desc="Shown on the public registration forms; applicants must accept them before submitting.">
        <Section name="terms">
          <FormField name="messExpiryAlertDays" label="Warn when a mess plan expires within (days)">
            <Input name="messExpiryAlertDays" type="number" min="0" max="30" defaultValue={v(s, "messExpiryAlertDays")} />
          </FormField>
          <FormField name="pgRentDueDay" label="PG rent due on day of month">
            <Input name="pgRentDueDay" type="number" min="1" max="28" defaultValue={v(s, "pgRentDueDay")} />
          </FormField>
          <FormField name="messTerms" label="Mess subscription terms" className="sm:col-span-2">
            <Textarea name="messTerms" rows={6} defaultValue={v(s, "messTerms")} />
          </FormField>
          <FormField name="pgTerms" label="PG admission terms & house rules" className="sm:col-span-2">
            <Textarea name="pgTerms" rows={8} defaultValue={v(s, "pgTerms")} />
          </FormField>
        </Section>
      </Card>
    );

  if (tab === "accounts") return <Accounts accounts={accounts} meId={meId} customers={customers} />;

  return (
    <Card title="Business details">
      <Section name="business">
        <FormField name="brandName" label="Brand name"><Input name="brandName" defaultValue={v(s, "brandName")} /></FormField>
        <FormField name="tagline" label="Tagline"><Input name="tagline" defaultValue={v(s, "tagline")} /></FormField>
        <FormField name="legalName" label="Legal / full name" className="sm:col-span-2"><Input name="legalName" defaultValue={v(s, "legalName")} /></FormField>
        <FormField name="foundedYear" label="Founded"><Input name="foundedYear" type="number" defaultValue={v(s, "foundedYear")} /></FormField>
        <FormField name="fssaiNumber" label="FSSAI registration no."><Input name="fssaiNumber" defaultValue={v(s, "fssaiNumber")} /></FormField>
        <FormField name="gstin" label="GSTIN (if registered)"><Input name="gstin" defaultValue={v(s, "gstin")} /></FormField>
      </Section>
    </Card>
  );
}

function HoursRow({ d, h }: { d: number; h: { open: string; close: string; closed: boolean } }) {
  const [closed, setClosed] = useState(h.closed);
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl bg-cream/40 px-3 py-2">
      <span className="w-24 text-[14px] font-semibold">{DAY_NAMES_CLIENT[d]}</span>
      <Input type="time" name={`open_${d}`} defaultValue={h.open} disabled={closed} className="h-9 w-32" />
      <span className="text-muted">to</span>
      <Input type="time" name={`close_${d}`} defaultValue={h.close} disabled={closed} className="h-9 w-32" />
      <Checkbox name={`closed_${d}`} checked={closed} onChange={(e) => setClosed(e.target.checked)} label="Closed" />
    </div>
  );
}

function Accounts({ accounts, meId, customers }: { accounts: Account[]; meId: string; customers: number }) {
  return (
    <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
      <Card title="Dashboard accounts" desc={`Owner accounts have full access. Staff accounts can only handle orders, bookings, menu availability, attendance and mess meal counts. ${customers} customer account${customers === 1 ? "" : "s"} registered on the website.`}>
        <ul className="divide-y divide-line rounded-xl border border-line">
          {accounts.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-2 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {a.name} {a.id === meId ? <span className="text-[12px] text-muted">(you)</span> : null}
                </p>
                <p className="text-[12.5px] text-muted">
                  {a.email} · last sign-in {a.lastLogin}
                </p>
              </div>
              <Badge tone={a.role === "ADMIN" ? "terracotta" : "blue"}>{a.role === "ADMIN" ? "Owner" : "Staff"}</Badge>
              {!a.isActive ? <Badge tone="red">Disabled</Badge> : null}
              {a.id !== meId ? (
                <>
                  <ActionButton action={updateAccountAction} fields={{ id: a.id, role: a.role === "ADMIN" ? "STAFF" : "ADMIN" }} confirm={`Make ${a.name} ${a.role === "ADMIN" ? "staff" : "an owner (full access)"}?`} variant="ghost">
                    Make {a.role === "ADMIN" ? "staff" : "owner"}
                  </ActionButton>
                  <ActionButton action={updateAccountAction} fields={{ id: a.id, isActive: a.isActive ? "0" : "1" }} confirm={a.isActive ? `Disable ${a.name}'s access?` : undefined} variant="ghost">
                    {a.isActive ? "Disable" : "Enable"}
                  </ActionButton>
                  <Dialog title={`Reset password · ${a.name}`} trigger={(open) => <Button size="sm" variant="ghost" onClick={open}>Reset password</Button>}>
                    {(close) => (
                      <ActionForm action={resetPasswordAction} onSuccess={close} className="space-y-4">
                        <input type="hidden" name="id" value={a.id} />
                        <FormField name="password" label="New password" hint="At least 10 characters. Share it privately.">
                          <Input name="password" type="password" autoComplete="new-password" />
                        </FormField>
                        <SubmitButton>Reset</SubmitButton>
                      </ActionForm>
                    )}
                  </Dialog>
                </>
              ) : null}
            </li>
          ))}
        </ul>
      </Card>
      <div className="space-y-6">
        <Card title="Add an account">
          <ActionForm action={createAccountAction} className="grid gap-4">
            <FormField name="name" label="Name"><Input name="name" /></FormField>
            <FormField name="email" label="Email (used to sign in)"><Input name="email" type="email" autoComplete="off" /></FormField>
            <FormField name="role" label="Access">
              <Select name="role" defaultValue="STAFF">
                <option value="STAFF">Staff — orders, bookings, availability, attendance</option>
                <option value="ADMIN">Owner — full access</option>
              </Select>
            </FormField>
            <FormField name="password" label="Temporary password" hint="At least 10 characters"><Input name="password" type="password" autoComplete="new-password" /></FormField>
            <div><SubmitButton>Create account</SubmitButton></div>
          </ActionForm>
        </Card>
        <Card title="Change my password">
          <ActionForm action={changeMyPasswordAction} className="grid gap-4">
            <FormField name="current" label="Current password"><Input name="current" type="password" autoComplete="current-password" /></FormField>
            <FormField name="password" label="New password"><Input name="password" type="password" autoComplete="new-password" /></FormField>
            <FormField name="confirm" label="Confirm"><Input name="confirm" type="password" autoComplete="new-password" /></FormField>
            <div><SubmitButton variant="secondary">Change password</SubmitButton></div>
          </ActionForm>
        </Card>
      </div>
    </div>
  );
}
