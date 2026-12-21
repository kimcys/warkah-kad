import { ceremonyTitle, ceremonyFor, secondaryDate } from "@warkah/card-kit";
import { h } from "./dom.js";
import { t, getLang } from "./i18n.js";
import { calendars, ceremonyTitles, printDetails } from "../../shared/print-details.js";

const label = (ms,en) => getLang()==="ms"?ms:getLang()==="en"?en:t(ms);
export function calendarLabel(id) {
  return {
    gregorian:label("Masihi sahaja (biasa)","Gregorian only"),
    hijri:label("Masihi + Hijrah (Islam)","Gregorian + Hijri (Islamic)"),
    chinese:label("Masihi + Cina","Gregorian + Chinese"),
    tamil:label("Masihi + India (Tamil)","Gregorian + Indian (Tamil)")
  }[id];
}
function field(title,control) {
  control.setAttribute("aria-label",title);
  return h("label",{class:"field"},h("span",{class:"lab"},title),control);
}
const option = (value,text,selected) => h("option",{value,selected},text);

export function ceremonyFields(draft, commit, digital=false) {
  const current = digital ? {...draft.host.wording} : printDetails(draft);
  const save = values => commit({host:{[digital?"wording":"print"]:values},
    ...(digital && values.mode==="general" ? {features:{ayat:false,doa:false}} : {})});
  const select = h("select",{},...ceremonyTitles.map(text=>option(text,ceremonyTitle(text,getLang()),current.title===text)));
  if(current.title && !ceremonyTitles.includes(current.title)) {
    // Keep a previously saved title visible without offering new free-text titles.
    select.prepend(h("option",{value:current.title,selected:true,disabled:true},current.title));
  }
  select.onchange = () => {
    const profile=ceremonyFor(select.value,draft.lang);
    const values={version:2,title:select.value,mode:profile.religious?"islamic":"general",bismillah:profile.bismillah,
      ...((digital ? draft.host?.wording?.calendarChosen : draft.host?.print?.calendarChosen)?{}:{calendar:profile.calendar})};
    save(values);
  };
  const language = h("select",{onchange:e=>commit({lang:e.target.value})},
    option("ms","Bahasa Melayu",!draft.lang || draft.lang==="ms"),option("en","English",draft.lang==="en"),option("zh","简体中文",draft.lang==="zh"),option("ta","தமிழ்",draft.lang==="ta"));
  return h("div",{class:"field"},
    field(label("Bahasa kad","Card language"),language),
    field(label("Tajuk majlis","Ceremony title"),select));

}

let helpId=0;
function calendarField(select){
  const id="calendar-help-"+(++helpId);
  const name=label("Kalendar pada kad","Calendar on card");
  const entries=[
    ["Masihi","Gregorian","Tarikh biasa untuk hari majlis.","The main date of your event."],
    ["Islam (Hijrah)","Islamic (Hijri)","Tarikh mengikut kalendar Islam, dikira secara automatik.","The Islamic date, calculated automatically."],
    ["Cina (Lunar)","Chinese (Lunar)","Tarikh kalendar Cina, dikira daripada tarikh majlis.","The traditional Chinese date, calculated automatically from the event date."],
    ["India (Tamil)","Indian (Tamil)","Tarikh solar Tamil, dikira mengikut takwim Chennai.","The Tamil solar date, calculated using the Chennai convention."]
  ];
  const tip=h("div",{class:"calendar-tip",id,role:"tooltip",hidden:true},
    ...entries.map(([ms,en,desc,english])=>h("p",{},h("strong",{},label(ms,en))," · ",label(desc,english))),
    h("p",{},label("Tarikh Masihi sentiasa dipaparkan.","The Gregorian date always appears.")));
  const button=h("button",{type:"button",class:"calendar-info","aria-label":label("Panduan kalendar","Calendar guide"),
    "aria-controls":id,"aria-describedby":id,"aria-expanded":"false"},h("span",{"aria-hidden":"true"},"i"));
  const wrap=h("div",{class:"calendar-help"},button,tip);
  let pinned=false;
  const toggle=open=>{tip.hidden=!open;button.setAttribute("aria-expanded",String(open));};
  const close=()=>{pinned=false;toggle(false);};
  wrap.onpointerenter=e=>{if(e.pointerType==="mouse") toggle(true);};
  wrap.onpointerleave=()=>{if(!pinned && document.activeElement!==button) close();};
  button.onfocus=()=>toggle(true);
  button.onblur=close;
  button.onclick=()=>{button.focus({preventScroll:true});pinned=!pinned;toggle(pinned);};
  button.onkeydown=e=>{if(e.key==="Escape"){e.preventDefault();close();}};
  select.setAttribute("aria-label",name);
  select.id=id+"-choice";
  return h("div",{class:"field"},h("div",{class:"calendar-label"},h("label",{class:"lab",for:select.id},name),wrap),select);
}

export function printCalendar(draft,commit,digital=false,read=()=>draft) {
    const settings=digital ? draft.host.wording : printDetails(draft);
    const select=h("select",{},...calendars.map(id=>option(id,calendarLabel(id),settings.calendar===id)));
    const output=h("output",{class:"muted cd-hint",dir:"auto","aria-live":"polite","data-secondary-calendar":""});
    const result=h("div",{class:"field"},calendarField(select),output);
    result.refresh=()=>{
      const value=secondaryDate(read().date?.start,select.value,read().date?.timeZone || "Asia/Kuala_Lumpur",read().lang);
      output.textContent=value || (select.value==="gregorian"?"":label("Pilih tarikh majlis untuk melihat tarikh kalendar.","Choose an event date to see the calendar date."));
      output.hidden=select.value==="gregorian";
    };
    select.onchange=()=>{commit({host:{[digital?"wording":"print"]:{version:2,calendar:select.value,calendarChosen:true}}});result.refresh();};
    result.refresh();
    return result;
}
