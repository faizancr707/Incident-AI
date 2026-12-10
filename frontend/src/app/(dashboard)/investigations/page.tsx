"use client";
import { useState,useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { getIncidents } from "@/lib/api";
import { InvestigationView } from "@/components/investigations/investigation-view";
import { RequestState } from "@/components/ui/request-state";
export default function Investigations(){
  const [selected,setSelected]=useState("");
  useEffect(()=>{setSelected(new URLSearchParams(location.search).get("incident") || "");},[]);
  const query=useQuery({queryKey:["incidents"],queryFn:getIncidents});
  if(query.error || query.isLoading) return <RequestState loading={query.isLoading} error={query.error} retry={()=>query.refetch()}/>;
  if(!query.data?.length) return <div className="text-center p-6"><RequestState empty="Report an incident to open your investigation workspace."/><Link className="underline" href="/incidents">Open incidents</Link></div>;
  const id=selected || query.data[0].id;
  return <><label className="record-picker">Investigation workspace <select className="max-w-full border rounded-lg p-2 ml-1" value={id} onChange={e=>setSelected(e.target.value)}>{query.data.map(i=><option key={i.id} value={i.id}>{i.id} · {i.title}</option>)}</select></label><InvestigationView id={id} key={id} workspace/></>;
}
