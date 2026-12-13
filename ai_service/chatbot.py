"""
SIPIP AI Service - Intelligent Role-Aware Assistant Chatbot
Synthesizes natural-language investigative & citizen responses strictly from
server-retrieved, role-scoped context (RBAC enforced upstream + guarded in prompt).
Supports Google Gemini when LLM_API_KEY is set, with a rich deterministic
multi-turn reasoning fallback when offline.
"""

import os
import re
import json
import logging
from typing import Dict, Any, List, Optional

logger = logging.getLogger("sipip.chatbot")
logger.setLevel(logging.INFO)


def _gemini_chat_reply(
    message: str,
    history: List[Dict[str, str]],
    role: str,
    user_name: str,
    grounded_context: Dict[str, Any],
    blocked_notice: Optional[str],
    api_key: str,
) -> Optional[str]:
    """Use Google Gemini to synthesize a grounded, role-compliant answer."""
    try:
        from google import genai
        client = genai.Client(api_key=api_key)

        system_rules = f"""You are the SIPIP (Smart Integrated Police Intelligence Platform) Role-Aware Intelligence Assistant.
Active User: {user_name} | Server-Verified Role: {role}

STRICT SECURITY & RBAC RULES:
1. NEVER reveal or fabricate data outside the provided Grounded Context JSON.
2. If blocked_notice is present, clearly enforce the access denial and explain what the {role} role is permitted to access.
3. For CITIZEN role: discuss ONLY their own filed complaints, complaint drafting help (English/Hinglish/Hindi/Marathi), and procedural guidance.
4. For INVESTIGATOR role: analyze cases, complaints, CCTV leads, crime hotspots, SHA-256 evidence integrity, and similarity clusters. Emphasize that AI similarity and CV detections are leads requiring human verification.
5. For ADMIN role: also analyze audit logs, departmental personnel roster, and evaluation metrics.
6. Be concise, factual, cite exact IDs (e.g. CAS/2026/00001, SIP/2026/00001, CAM-NGP-SBD-01), and use bullet points when listing records."""

        conv = "\n".join(
            f"{m.get('role', 'user').upper()}: {m.get('content', '')}"
            for m in history[-6:]
        )

        prompt = f"""{system_rules}

Blocked Notice: {blocked_notice or 'None'}
Grounded Live Database Context:
{json.dumps(grounded_context, indent=2)[:7500]}

Recent Conversation:
{conv}

USER QUESTION:
{message}

Respond directly and concisely in plain text / markdown bullets."""

        resp = client.models.generate_content(model="gemini-2.5-flash", contents=prompt)
        return resp.text.strip()
    except Exception as e:
        logger.warning(f"Gemini chat synthesis failed ({e}), using deterministic reasoning engine.")
        return None


def generate_chat_reply(
    message: str,
    history: List[Dict[str, str]],
    role: str,
    user_name: str,
    intent: str,
    grounded_context: Dict[str, Any],
    blocked_notice: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Generate an intelligent, role-scoped assistant response with citations.
    """
    if blocked_notice:
        return {
            "reply": blocked_notice,
            "model_used": f"SIPIP RBAC Policy Guard ({role})",
            "rbac_blocked": True,
        }

    api_key = os.environ.get("LLM_API_KEY", "").strip()
    if api_key:
        llm_reply = _gemini_chat_reply(
            message, history, role, user_name, grounded_context, blocked_notice, api_key
        )
        if llm_reply:
            return {
                "reply": llm_reply,
                "model_used": "Google Gemini 2.5 Flash (Role-Scoped RAG)",
                "rbac_blocked": False,
            }

    # Deterministic Intelligent Multi-Turn Synthesis from Grounded Context
    parts: List[str] = []

    if intent == "CRIME_HEATMAP" and "heatmap" in grounded_context:
        hm = grounded_context["heatmap"]
        top_st = hm.get("topStation") or {}
        top_zone = hm.get("topZone") or {}
        parts.append(
            f"**Spatial Crime-Rate Analysis ({hm.get('totalComplaints', 0)} mapped incidents across Nagpur):**"
        )
        if top_st:
            parts.append(
                f"• **Highest-Crime Station:** {top_st.get('station')} with **{top_st.get('count')} complaints** ({top_st.get('sharePct')}% of total), dominated by `{top_st.get('dominantCrime')}`."
            )
        if top_zone:
            parts.append(
                f"• **Peak Micro-Hotspot:** {top_zone.get('name')} ({top_zone.get('count')} incidents, Risk: `{top_zone.get('riskLevel')}`)."
            )
        stations = hm.get("stations", [])[:4]
        if stations:
            ranking = ", ".join(
                f"{s['station'].replace(' (demo)', '')} ({s['count']})" for s in stations
            )
            parts.append(f"• **Top Stations:** {ranking}.")

    elif intent == "CCTV_SEARCH" and "cctvMatches" in grounded_context:
        hits = grounded_context["cctvMatches"]
        if not hits:
            parts.append(
                "No indexed CCTV frames matched your exact query terms. Try searching by vehicle type (`motorcycle`, `scooter`, `car`), color (`black`, `red`, `white`), or locality (`Sitabuldi`, `Dharampeth`, `Itwari`)."
            )
        else:
            parts.append(
                f"**CCTV Computer Vision Search ({len(hits)} matching detection lead(s)):**"
            )
            for h in hits[:4]:
                objs = ", ".join(
                    f"{o.get('color', '')} {o.get('label')} ({int(o.get('confidence', 0)*100)}%)".strip()
                    for o in h.get("detectedObjects", [])
                )
                parts.append(
                    f"• **{h['cameraId']}** ({h['station']}) — {h['location']} | Status: `{h['verificationStatus']}` | Detected: {objs}"
                )
            parts.append(
                "_Note: Automated CV detections are investigative leads only and require officer verification._"
            )

    elif intent == "CASE_DETAIL" and "caseDetail" in grounded_context:
        cd = grounded_context["caseDetail"]
        k = cd.get("case", {})
        ev_list = cd.get("evidence", [])
        sim_list = cd.get("similarComplaints", [])
        parts.append(
            f"**Dossier Briefing — {k.get('caseNumber')}** (`{k.get('status')}`, Priority: `{k.get('priority')}`):"
        )
        parts.append(
            f"• **Station & Officer:** {k.get('station')} | IO: {k.get('assignedToName', 'Unassigned')}"
        )
        parts.append(f"• **Objective:** {k.get('summary')}")
        if ev_list:
            passed = sum(1 for e in ev_list if e.get("integrityStatus") == "PASSED")
            alerts = sum(
                1
                for e in ev_list
                if e.get("integrityStatus") in ("TAMPERED_ALERT", "MISSING_FILE")
            )
            parts.append(
                f"• **Evidence Locker:** {len(ev_list)} file(s) deposited ({passed} SHA-256 verified passed, {alerts} tamper alert(s))."
            )
        if sim_list:
            top_sim = sim_list[0]
            cmp_num = top_sim.get("complaint", {}).get("complaintNumber", "N/A")
            score_pct = int(round(top_sim.get("similarityScore", 0) * 100))
            parts.append(
                f"• **Top Semantic Lead:** {cmp_num} ({score_pct}% similarity) — {top_sim.get('reason')}"
            )

    elif intent == "EVIDENCE_INTEGRITY" and "integrityStats" in grounded_context:
        st = grounded_context["integrityStats"]
        parts.append("**Cryptographic Evidence Integrity Audit (SHA-256):**")
        parts.append(
            f"• **Total Deposited Files:** {st.get('total', 0)} ({st.get('withSha256Baseline', 0)} with SHA-256 custody baseline)."
        )
        parts.append(
            f"• **Verification Breakdown:** {st.get('verifiedPassed', 0)} PASSED, {st.get('tamperedAlerts', 0)} TAMPERED_ALERT, {st.get('missingFiles', 0)} MISSING_FILE, {st.get('unverified', 0)} pending verification."
        )
        parts.append(
            "_Reminder: A matching SHA-256 hash confirms the stored file has not changed since intake; it does not by itself prove original capture authenticity._"
        )

    elif intent == "COMPLAINT_DRAFT" and "extractedDraft" in grounded_context:
        d = grounded_context["extractedDraft"]
        parts.append(
            f"**Smart Complaint Extraction Preview (`{d.get('detected_language', 'Auto')}`):**"
        )
        parts.append(f"• **Classification:** `{d.get('incident_type')}`")
        parts.append(f"• **Location:** {d.get('location')}")
        parts.append(f"• **Time Window:** {d.get('incident_datetime')}")
        parts.append(
            f"• **Items / Loss:** {', '.join(d.get('items_stolen_or_damaged', []))}"
        )
        if d.get("missing_fields"):
            parts.append(
                f"• **Missing Details to Clarify:** {'; '.join(d.get('missing_fields', []))}"
            )
        parts.append(
            "_This is a preliminary AI draft. Please review and confirm all particulars before submitting._"
        )

    elif intent == "MY_COMPLAINTS" and "ownComplaints" in grounded_context:
        cmps = grounded_context["ownComplaints"]
        if not cmps:
            parts.append(
                f"No complaints are currently registered under your account ({user_name}). You can file a new report using the Smart Complaint Assistant."
            )
        else:
            parts.append(
                f"**Your Filed Complaints ({len(cmps)} record(s) under {user_name}):**"
            )
            for c in cmps[:5]:
                case_note = f"Linked Case: `{c['caseId']}`" if c.get("caseId") else "Under Station Review"
                parts.append(
                    f"• **{c['complaintNumber']}** — `{c['incidentType']}` at {c['location']} | Status: `{c['status']}` ({case_note})"
                )

    elif intent == "AUDIT_TRAIL" and "auditLogs" in grounded_context:
        logs = grounded_context["auditLogs"]
        parts.append(f"**Forensic Audit Ledger Summary (latest {len(logs)} event(s)):**")
        for l in logs[:5]:
            parts.append(
                f"• `{l['action']}` by **{l['actorName']}** ({l['actorRole']}) on `{l.get('targetLabel') or l['targetId']}`"
            )

    elif intent == "USER_ROSTER" and "users" in grounded_context:
        users = grounded_context["users"]
        by_role: Dict[str, int] = {}
        for u in users:
            by_role[u["role"]] = by_role.get(u["role"], 0) + 1
        summary_str = ", ".join(f"{r}: {cnt}" for r, cnt in by_role.items())
        parts.append(f"**Departmental & Portal User Roster ({len(users)} total — {summary_str}):**")
        for u in users[:6]:
            badge = f" [{u['badgeNumber']}]" if u.get("badgeNumber") else ""
            parts.append(f"• **{u['name']}** (`{u['role']}`){badge} — {u.get('station', 'Central')}")

    elif intent == "EVALUATION" and "evaluation" in grounded_context:
        ev = grounded_context["evaluation"]
        m = ev.get("metrics", {})
        tf = m.get("keywordBaseline", {})
        emb = m.get("vectorEmbeddings", {})
        ext = ev.get("extractionEvaluation", {})
        cctv = ev.get("cctvRetrievalEvaluation", {})
        parts.append("**Empirical System Evaluation Metrics:**")
        parts.append(
            f"• **TF-IDF Baseline:** P@5 = {round(tf.get('precisionAt5', 0)*100, 1)}%, R@5 = {round(tf.get('recallAt5', 0)*100, 1)}%, FPR = {round(tf.get('falsePositiveRate', 0)*100, 2)}%"
        )
        parts.append(
            f"• **Dense Embeddings:** P@5 = {round(emb.get('precisionAt5', 0)*100, 1)}%, R@5 = {round(emb.get('recallAt5', 0)*100, 1)}%, FPR = {round(emb.get('falsePositiveRate', 0)*100, 2)}%"
        )
        if ext:
            parts.append(
                f"• **Missing-Field Detection Recall:** {round(ext.get('missingFieldRecall', 0)*100, 1)}% across {ext.get('evaluatedComplaints', 0)} labeled complaints."
            )
        if cctv:
            parts.append(
                f"• **CCTV Retrieval:** P@3 = {round(cctv.get('precisionAt3', 0)*100, 1)}%, R@3 = {round(cctv.get('recallAt3', 0)*100, 1)}%."
            )

    elif intent == "SIMILAR_SEARCH" and "similarMatches" in grounded_context:
        matches = grounded_context["similarMatches"]
        if not matches:
            parts.append("No high-similarity complaints matched that narrative across stations.")
        else:
            parts.append(f"**Cross-Station Similar Complaint Matches ({len(matches)} found):**")
            for m in matches[:4]:
                c = m["complaint"]
                parts.append(
                    f"• **{c['complaintNumber']}** (`{c['incidentType']}`, {c['station']}) — **{int(round(m['similarityScore']*100))}%**: {m['reason']}"
                )
            parts.append("_Similarity is an investigative lead, not legal proof. Human verification is required._")

    else:
        # Role-aware intelligent overview & capability guide
        stats = grounded_context.get("overview", {})
        if role == "CITIZEN":
            parts.append(
                f"Hello **{user_name}**. Under your **CITIZEN** clearance, I can help you check the status of your own filed complaints ({stats.get('ownComplaintCount', 0)} on record), extract structured drafts from English/Hinglish/Hindi/Marathi descriptions, and identify missing details before submission."
            )
        elif role == "INVESTIGATOR":
            parts.append(
                f"Ready to assist, **{user_name}** (**INVESTIGATOR** clearance). Currently tracking **{stats.get('totalCases', 0)} active cases**, **{stats.get('totalComplaints', 0)} complaints**, and **{stats.get('totalCctv', 0)} indexed CCTV leads**. Ask me about crime hotspots, CCTV detections, specific case dossiers (e.g. `CAS/2026/00001`), similar complaints, or SHA-256 evidence integrity."
            )
        else:
            parts.append(
                f"Command assistant active for **{user_name}** (**ADMIN** clearance). Full access enabled across **{stats.get('totalCases', 0)} cases**, **{stats.get('totalComplaints', 0)} complaints**, **{stats.get('totalCctv', 0)} CCTV leads**, **{stats.get('totalUsers', 0)} system users**, and the forensic audit trail."
            )

    return {
        "reply": "\n".join(parts),
        "model_used": f"SIPIP Role-Scoped Intelligence Engine ({role})",
        "rbac_blocked": False,
    }

