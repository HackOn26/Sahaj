'use client';

// Screen 3 — the household constitution editor. Saving PUTs /api/household
// (the only constitution-mutation path). Changes flow into the next solve.
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/client';
import type {
  AutopilotLevel,
  Diet,
  FeedbackRule,
  HouseholdProfile,
  SubstitutionPolicy,
} from '@/core/types';

const DIETS: Diet[] = ['vegetarian', 'vegan', 'eggetarian', 'non_vegetarian', 'jain'];
const POLICIES: SubstitutionPolicy[] = ['exact_only', 'same_brand', 'cheaper_ok', 'ask_before_substitute'];
const AUTOPILOT: AutopilotLevel[] = ['off', 'suggest', 'prefill'];

export function SettingsEditor() {
  const [profile, setProfile] = useState<HouseholdProfile | null>(null);
  const [rules, setRules] = useState<FeedbackRule[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [feedbackStatus, setFeedbackStatus] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { profile: p, rules: r } = await api.getHousehold();
    setProfile(p);
    setRules(r);
  }, []);

  const sendFeedback = async () => {
    if (!feedback.trim()) return;
    setBusy(true);
    setFeedbackStatus(null);
    try {
      const result = await api.postFeedback(feedback);
      if (result.ok && result.rules) {
        const reason = result.rules[0]?.reason ?? 'Noted.';
        setFeedbackStatus(`Got it — ${reason} It won't be suggested again.`);
        setFeedback('');
        await load();
      } else if (result.parseFailed) {
        setFeedbackStatus(result.parseFailed.clarify);
      }
    } catch (err) {
      setFeedbackStatus(err instanceof Error ? err.message : 'failed');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void load().catch((err) => setStatus(err instanceof Error ? err.message : 'load failed'));
  }, [load]);

  const save = async () => {
    if (!profile) return;
    setBusy(true);
    setStatus(null);
    try {
      await api.putHousehold(profile);
      setStatus('Saved. This changes your next digest and baskets.');
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'save failed');
    } finally {
      setBusy(false);
    }
  };

  if (!profile) {
    return <p className="text-sm text-muted-foreground">{status ?? 'Loading constitution…'}</p>;
  }

  const toggleDiet = (d: Diet) =>
    setProfile({
      ...profile,
      diet: profile.diet.includes(d) ? profile.diet.filter((x) => x !== d) : [...profile.diet, d],
    });

  const autopilotCategories = [
    ...new Set([...Object.keys(profile.autopilot), ...Object.keys(profile.category_criticality)]),
  ].sort();

  return (
    <div style={{
      maxWidth: '900px',
      margin: '0 auto',
      padding: '24px 20px',
    }}>
      <h1 style={{
        fontSize: '24px',
        fontWeight: '400',
        color: '#0F1111',
        marginBottom: '24px',
        paddingBottom: '16px',
        borderBottom: '1px solid #E7E7E7',
      }}>
        Constitution
      </h1>

      {/* Diet */}
      <div>
        <div style={{
          fontSize: '11px',
          fontWeight: '600',
          color: '#565959',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          marginBottom: '10px',
          paddingBottom: '8px',
          borderBottom: '1px solid #E7E7E7',
        }}>
          Diet
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {DIETS.map((d) => (
            <button
              key={d}
              onClick={() => toggleDiet(d)}
              style={{
                padding: '6px 14px',
                fontSize: '13px',
                fontWeight: profile.diet.includes(d) ? '500' : '400',
                borderRadius: '4px',
                border: profile.diet.includes(d)
                  ? '2px solid #FF9900'
                  : '1px solid #D5D9D9',
                background: profile.diet.includes(d) ? '#FFF8F0' : '#FFFFFF',
                color: profile.diet.includes(d) ? '#0F1111' : '#565959',
                cursor: 'pointer',
                transition: 'all 0.15s',
              }}
            >
              {d.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Allergies */}
      <div>
        <div style={{
          fontSize: '11px',
          fontWeight: '600',
          color: '#565959',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          marginTop: '24px',
          marginBottom: '10px',
          paddingBottom: '8px',
          borderBottom: '1px solid #E7E7E7',
        }}>
          Allergies
        </div>
        {profile.allergies.length > 0 ? (
          <div style={{
            background: '#FEF2F2',
            border: '1px solid #FECACA',
            borderRadius: '6px',
            padding: '10px 14px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            marginBottom: '8px',
          }}>
            <span style={{
              fontSize: '13px',
              fontWeight: '500',
              color: '#CC0C39',
            }}>
              🚫 {profile.allergies.join(', ')}
            </span>
            <span style={{
              fontSize: '12px',
              color: '#991B1B',
              opacity: 0.7,
            }}>
              All products containing these are blocked
            </span>
          </div>
        ) : null}
        <input
          type="text"
          value={profile.allergies.join(', ')}
          onChange={(e) =>
            setProfile({
              ...profile,
              allergies: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
            })
          }
          placeholder="comma separated (e.g. peanut, shellfish)"
          style={{
            width: '100%',
            padding: '8px 12px',
            fontSize: '14px',
            color: '#0F1111',
            border: '1px solid #D5D9D9',
            borderRadius: '4px',
            background: '#FFFFFF',
            outline: 'none',
          }}
        />
      </div>

      {/* Substitution Policy */}
      <div>
        <div style={{
          fontSize: '11px',
          fontWeight: '600',
          color: '#565959',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          marginTop: '24px',
          marginBottom: '10px',
          paddingBottom: '8px',
          borderBottom: '1px solid #E7E7E7',
        }}>
          Substitution policy
        </div>
        <div style={{
          background: '#FFFFFF',
          border: '1px solid #E7E7E7',
          borderRadius: '8px',
          padding: '14px 16px',
        }}>
          <select
            value={profile.substitution_policy}
            onChange={(e) => setProfile({ ...profile, substitution_policy: e.target.value as SubstitutionPolicy })}
            style={{
              width: '100%',
              padding: '8px 12px',
              fontSize: '14px',
              color: '#0F1111',
              border: '1px solid #D5D9D9',
              borderRadius: '4px',
              background: '#FFFFFF',
              cursor: 'pointer',
              outline: 'none',
              appearance: 'none',
              backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12'%3E%3Cpath fill='%23565959' d='M6 8L1 3h10z'/%3E%3C/svg%3E")`,
              backgroundRepeat: 'no-repeat',
              backgroundPosition: 'right 12px center',
              paddingRight: '32px',
            }}
          >
            {POLICIES.map((p) => (
              <option key={p} value={p}>
                {p.replace(/_/g, ' ')}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Brand Locks */}
      <div>
        <div style={{
          fontSize: '11px',
          fontWeight: '600',
          color: '#565959',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          marginTop: '24px',
          marginBottom: '10px',
          paddingBottom: '8px',
          borderBottom: '1px solid #E7E7E7',
        }}>
          Brand locks
        </div>
        <div style={{
          background: '#FFFFFF',
          border: '1px solid #E7E7E7',
          borderRadius: '8px',
          overflow: 'hidden',
        }}>
          {Object.entries(profile.brand_locks).map(([category, brand], i, arr) => (
            <div key={category} style={{
              display: 'grid',
              gridTemplateColumns: '140px 1fr',
              alignItems: 'center',
              padding: '12px 16px',
              borderBottom: i < arr.length - 1 ? '1px solid #F0F2F2' : 'none',
            }}>
              <span style={{
                fontSize: '13px',
                color: '#565959',
                textTransform: 'lowercase',
              }}>
                {category}
              </span>
              <input
                type="text"
                value={brand}
                onChange={(e) =>
                  setProfile({ ...profile, brand_locks: { ...profile.brand_locks, [category]: e.target.value } })
                }
                style={{
                  padding: '6px 10px',
                  fontSize: '14px',
                  fontWeight: '500',
                  color: '#0F1111',
                  border: '1px solid #D5D9D9',
                  borderRadius: '4px',
                  background: '#FFFFFF',
                  outline: 'none',
                }}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Autopilot */}
      <div>
        <div style={{
          fontSize: '11px',
          fontWeight: '600',
          color: '#565959',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          marginTop: '24px',
          marginBottom: '10px',
          paddingBottom: '8px',
          borderBottom: '1px solid #E7E7E7',
        }}>
          Autopilot
        </div>
        <div style={{
          background: '#FFFFFF',
          border: '1px solid #E7E7E7',
          borderRadius: '8px',
          overflow: 'hidden',
        }}>
          {/* Table header */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: '1fr 140px',
            padding: '10px 16px',
            background: '#F7F8F8',
            borderBottom: '1px solid #E7E7E7',
          }}>
            <span style={{
              fontSize: '12px',
              fontWeight: '500',
              color: '#565959',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}>
              Category
            </span>
            <span style={{
              fontSize: '12px',
              fontWeight: '500',
              color: '#565959',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}>
              Mode
            </span>
          </div>

          {/* Table rows */}
          {autopilotCategories.map((category, i, arr) => (
            <div key={category} style={{
              display: 'grid',
              gridTemplateColumns: '1fr 140px',
              alignItems: 'center',
              padding: '10px 16px',
              borderBottom: i < arr.length - 1 ? '1px solid #F0F2F2' : 'none',
            }}>
              <span style={{
                fontSize: '14px',
                color: '#0F1111',
              }}>
                {category}
              </span>
              <select
                value={profile.autopilot[category] ?? 'prefill'}
                onChange={(e) =>
                  setProfile({ ...profile, autopilot: { ...profile.autopilot, [category]: e.target.value as AutopilotLevel } })
                }
                style={{
                  padding: '5px 10px',
                  fontSize: '13px',
                  color: (profile.autopilot[category] ?? 'prefill') === 'off'
                    ? '#CC0C39'
                    : (profile.autopilot[category] ?? 'prefill') === 'suggest'
                    ? '#B7791F'
                    : '#067D62',
                  fontWeight: '500',
                  border: '1px solid #D5D9D9',
                  borderRadius: '4px',
                  background: '#FFFFFF',
                  cursor: 'pointer',
                  outline: 'none',
                }}
              >
                {AUTOPILOT.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>

      {/* Save Button */}
      <button
        onClick={save}
        disabled={busy}
        style={{
          marginTop: '20px',
          padding: '10px 24px',
          background: '#FF9900',
          color: '#0F1111',
          border: '1px solid #FFA41C',
          borderRadius: '8px',
          fontSize: '14px',
          fontWeight: '600',
          cursor: busy ? 'not-allowed' : 'pointer',
          transition: 'background 0.15s',
          opacity: busy ? 0.6 : 1,
        }}
        onMouseEnter={e => !busy && (e.currentTarget.style.background = '#FA8900')}
        onMouseLeave={e => !busy && (e.currentTarget.style.background = '#FF9900')}
      >
        Save constitution
      </button>
      {status && (
        <span style={{
          marginLeft: '12px',
          fontSize: '13px',
          color: '#565959',
        }}>
          {status}
        </span>
      )}

      {/* Feedback Section */}
      <div style={{
        marginTop: '32px',
        paddingTop: '24px',
        borderTop: '1px solid #E7E7E7',
      }}>
        <div style={{
          fontSize: '11px',
          fontWeight: '600',
          color: '#565959',
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          marginBottom: '10px',
        }}>
          Tell Sahaj about a past order
        </div>
        <textarea
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder="e.g. this bread was stale — never again"
          rows={3}
          style={{
            width: '100%',
            padding: '10px 12px',
            fontSize: '14px',
            color: '#0F1111',
            border: '1px solid #D5D9D9',
            borderRadius: '6px',
            background: '#FFFFFF',
            resize: 'vertical',
            outline: 'none',
            fontFamily: 'inherit',
            lineHeight: '1.5',
            marginBottom: '10px',
          }}
          onFocus={e => e.currentTarget.style.borderColor = '#FF9900'}
          onBlur={e => e.currentTarget.style.borderColor = '#D5D9D9'}
        />
        <button
          onClick={sendFeedback}
          disabled={busy || !feedback.trim()}
          style={{
            padding: '8px 20px',
            background: '#FFFFFF',
            color: '#0F1111',
            border: '1px solid #D5D9D9',
            borderRadius: '6px',
            fontSize: '13px',
            fontWeight: '500',
            cursor: (busy || !feedback.trim()) ? 'not-allowed' : 'pointer',
            transition: 'all 0.15s',
            opacity: (busy || !feedback.trim()) ? 0.5 : 1,
          }}
          onMouseEnter={e => {
            if (!busy && feedback.trim()) {
              e.currentTarget.style.background = '#F0F2F2'
              e.currentTarget.style.borderColor = '#B5B9B9'
            }
          }}
          onMouseLeave={e => {
            e.currentTarget.style.background = '#FFFFFF'
            e.currentTarget.style.borderColor = '#D5D9D9'
          }}
        >
          Send feedback
        </button>
        {feedbackStatus && (
          <p style={{
            marginTop: '10px',
            fontSize: '13px',
            color: '#067D62',
          }}>
            {feedbackStatus}
          </p>
        )}
      </div>

      {/* Learned Rules */}
      {rules.length > 0 && (
        <div>
          <div style={{
            fontSize: '11px',
            fontWeight: '600',
            color: '#565959',
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            marginTop: '24px',
            marginBottom: '10px',
            paddingBottom: '8px',
            borderBottom: '1px solid #E7E7E7',
          }}>
            Learned rules
          </div>
          <div style={{
            background: '#FFFFFF',
            border: '1px solid #E7E7E7',
            borderRadius: '8px',
            padding: '16px',
          }}>
            {rules.map((r, i) => (
              <div key={`${r.product_id}-${i}`} style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                marginBottom: i < rules.length - 1 ? '12px' : '0',
                paddingBottom: i < rules.length - 1 ? '12px' : '0',
                borderBottom: i < rules.length - 1 ? '1px solid #F0F2F2' : 'none',
              }}>
                <span style={{
                  padding: '2px 8px',
                  fontSize: '11px',
                  fontWeight: '500',
                  borderRadius: '3px',
                  border: '1px solid',
                  borderColor: r.rule === 'avoid' ? '#FECACA' : '#E7E7E7',
                  background: r.rule === 'avoid' ? '#FEF2F2' : '#F7F8F8',
                  color: r.rule === 'avoid' ? '#CC0C39' : '#565959',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  flexShrink: 0,
                }}>
                  {r.rule}
                </span>
                <span style={{
                  fontSize: '13px',
                  color: '#0F1111',
                  lineHeight: '1.6',
                }}>
                  {r.reason}{' '}
                  <span style={{ color: '#9B9B96', fontSize: '12px' }}>({r.product_id})</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
