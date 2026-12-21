import { garment, GARMENTS } from "@warkah/card-kit";
import { h } from "./dom.js";
import { t } from "./i18n.js";

export function complexionFields(draft,commit){
  return h("div",{class:"field"},...["groom","bride"].map(who=>{
    const select=h("select",{"aria-label":t(who==="groom"?"Rona kulit pengantin lelaki":"Rona kulit pengantin perempuan")},...[
      ["paper","Ikut rekaan"],["light","Cerah"],["medium","Sederhana"],["deep","Gelap"]
    ].map(([value,label])=>h("option",{value,selected:(draft.couple?.faceTone?.[who] || "paper")===value},t(label))));
    select.onchange=()=>commit({couple:{faceTone:{[who]:select.value}}});
    return h("label",{class:"field"},h("span",{class:"lab"},t(who==="groom"?"Rona kulit pengantin lelaki":"Rona kulit pengantin perempuan")),select);
  }));
}

export function wardrobeFields(draft,commit){
  const node=h("div",{class:"field"},h("span",{class:"lab"},t("Pakaian cadangan")));
  for(const [key,who,fallback] of [["men","groom",["kemeja","sut","melayu"]],["women","bride",["kurung","gaun","kebaya"]]]){
    let selected=[...(draft.dressCode?.[key] || fallback)];
    const checks=[];
    const group=h("fieldset",{class:"wardrobe-choices"},h("legend",{},t(who==="groom"?"Lelaki":"Wanita")));
    for(const g of GARMENTS.filter(g=>g.who===who)){
      const check=h("input",{type:"checkbox",checked:selected.includes(g.id)});
      const art=h("span",{"aria-hidden":"true"});art.innerHTML=garment(g.id);
      const refresh=()=>checks.forEach(([input,id])=>input.disabled=selected.length>=3 && !selected.includes(id));
      check.onchange=()=>{
        selected=check.checked?[...selected,g.id]:selected.filter(id=>id!==g.id);
        // Keep at least one garment so an empty list cannot silently become the old default.
        if(!selected.length){check.checked=true;selected=[g.id];}
        commit({dressCode:{[key]:selected}});
        refresh();
      };
      checks.push([check,g.id]);
      group.append(h("label",{},check,art,h("span",{},t(g.ms))));
      refresh();
    }
    node.append(group);
  }
  return node;
}
