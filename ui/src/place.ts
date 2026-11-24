// “Routing”: choose an open project or keep the thought for later.
export type Icon = 'arrow' | 'folder' | 'pad' | 'term' | 'plus' | 'search' | 'later';
export type Row = {to:string;mark:Icon;name:string;dim:string[]};
export function rows(o:{open:{id:string;name:string;kind:string}[];moving:boolean}):Row[]{
  const list=o.open.filter(p=>p.kind==='folder').map((p):Row=>({to:p.id,mark:'folder',name:p.name,dim:[]}));
  list.push({to:'add',mark:'plus',name:'Open a folder…',dim:[]});
  if(!o.moving) list.push({to:'later',mark:'later',name:'For later',dim:[]});
  return list;
}

export const newProjectRow = (name?: string) => ({ name: name ? `New project ${name}` : 'Create a folder…', mark: 'plus' as const });
