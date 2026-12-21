import { h } from "./dom.js";
import { t } from "./i18n.js";

export function hostFields(draft,commit,redraw){
  const current=structuredClone(draft.host?.inviting || {mode:"first"});
  const select=h("select",{"aria-label":t("Siapa yang menjemput?")},...[
    ["first","Ibu bapa pengantin yang didahulukan"],["both","Kedua-dua keluarga"],
    ["guardians","Penjaga atau wakil keluarga"],["couple","Pasangan sendiri"]
  ].map(([value,label])=>h("option",{value,selected:current.mode===value},t(label))));
  select.onchange=()=>{
    const inviting={mode:select.value};
    if(select.value==="both" && !current.groom && !current.bride) inviting[draft.couple?.first==="bride"?"bride":"groom"]=draft.host?.parents || [];
    commit({host:{inviting}});
    redraw();
  };
  const node=h("div",{class:"field"},h("label",{},h("span",{class:"lab"},t("Siapa yang menjemput?")),select));
  function input(key,index,label){
    const el=h("input",{type:"text",dir:"auto",maxlength:90,value:current[key]?.[index] || "","aria-label":t(label)});
    el.oninput=()=>{
      const names=[...(current[key] || [])];names[index]=el.value;current[key]=names;
      commit({host:{inviting:{[key]:names}}});
    };
    return h("label",{class:"field"},h("span",{class:"lab"},t(label)),el);
  }
  if(current.mode==="both"){
    for(const who of draft.couple?.first==="bride"?["bride","groom"]:["groom","bride"]){
      node.append(h("div",{class:"cd-two"},...["father","mother"].map((_,i)=>input(who,i,who==="groom"?(i?"Ibu pengantin lelaki":"Bapa pengantin lelaki"):(i?"Ibu pengantin perempuan":"Bapa pengantin perempuan")))));
    }
  } else if(current.mode==="guardians"){
    const el=h("textarea",{rows:4,dir:"auto","aria-label":t("Nama penjaga atau wakil (satu nama setiap baris)")},(current.guardians || []).join("\n"));
    el.oninput=()=>commit({host:{inviting:{guardians:el.value.split("\n").slice(0,4).map(s=>s.slice(0,90))}}});
    node.append(h("label",{class:"field"},h("span",{class:"lab"},t("Nama penjaga atau wakil (satu nama setiap baris)")),el));
  }
  return node;
}
