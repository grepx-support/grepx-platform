/*
 * Copyright (c) 2026 GrepX Private Limited (grepx.sg). All rights reserved.
 * This file is part of the GrepX platform and is proprietary and confidential.
 * Unauthorised copying, use, modification or distribution is strictly prohibited.
 */
// A grid's views for everyone in the business (/grid-views/<place>): read by all, saved by the admin.
//   <DataGrid ... shared={useSharedViews("job-sheet")} />
import { useEffect, useState } from "react";
import { api, run } from "../shell.js";

export function useSharedViews(place) {
  const [state, setState] = useState({ list: [], canSet: false });
  useEffect(() => {
    let gone = false;
    api(`/grid-views/${place}`).then((r) => { if (!gone) setState({ list: r.views || [], canSet: !!r.can_set }); }, () => {});
    return () => { gone = true; };
  }, [place]);
  const save = async (list) => {
    const r = await run(() => api(`/grid-views/${place}`, { method: "PUT", body: { views: list } }), "Saved for everyone");
    if (r) setState({ list: r.views || [], canSet: true });
  };
  return { ...state, save };
}
