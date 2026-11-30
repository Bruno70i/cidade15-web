const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');

// Página mínima: só o campo de busca e a lista de sugestões.
function pagina({caminhos={}, regioes={}}={}) {
  const documento={activeElement:null};
  const elemento=()=>({hidden:true,value:'',innerHTML:'',ouvintes:{},atributos:{},
    addEventListener(nome,fn){this.ouvintes[nome]=fn;},
    setAttribute(nome,valor){this.atributos[nome]=String(valor);},
    removeAttribute(nome){delete this.atributos[nome];},
    select(){}, blur(){documento.activeElement=null;}});
  const campo=elemento(), lista=elemento();
  documento.getElementById=id=>({busca:campo,sugestoes:lista})[id];
  const estado={caminhos,regioes};
  const window={
    MapaMundo:{notaECor:()=>null},
    RegioesMapa:{caminhoCidade:id=>estado.caminhos[String(id)]??[],obter:id=>estado.regioes[id]},
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../busca.js'),'utf8'),{window,document:documento,setTimeout});
  const abertas=[];
  window.Busca.iniciar(id=>abertas.push(id));
  const digitar=texto=>{campo.value=texto;documento.activeElement=campo;campo.ouvintes.input();};
  const itens=()=>[...lista.innerHTML.matchAll(/<span class="cidade">(.*?)<\/span><\/li>/g)]
    .map(m=>m[1].replace(/<[^>]+>/g,''));
  return {Busca:window.Busca,digitar,itens,lista,estado,abertas,campo};
}

const BRASIL={'pais:BRA':{nome:'Brasil'},'estado:GO':{nome:'Goiás',sigla:'GO'},'estado:PI':{nome:'Piauí',sigla:'PI'},
  'estado:SP':{nome:'São Paulo',sigla:'SP'},'estado:RS':{nome:'Rio Grande do Sul',sigla:'RS'}};

test('cidades com o mesmo nome aparecem com a sigla do estado, em ordem de estado',()=>{
  const p=pagina({regioes:BRASIL,caminhos:{
    1:['pais:BRA','estado:RS'],2:['pais:BRA','estado:PI'],3:['pais:BRA','estado:GO'],4:['pais:BRA','estado:SP']}});
  p.Busca.atualizar([
    {city_id:1,name:'Bom Jesus',country:'Brazil'},{city_id:2,name:'Bom Jesus',country:'Brazil'},
    {city_id:3,name:'Bom Jesus',country:'Brazil'},{city_id:4,name:'Santos',country:'Brazil'}]);
  p.digitar('bom j');
  assert.deepEqual(p.itens(),['Bom Jesus, GO','Bom Jesus, PI','Bom Jesus, RS']);
  p.digitar('santos');
  assert.deepEqual(p.itens(),['Santos, SP']);
});

test('fora do Brasil aparecem a província e o país, sem repetir o nome da cidade',()=>{
  const p=pagina({
    regioes:{'pais:FRA':{nome:'França'},'estado:FRA-75':{nome:'Paris'},'estado:FRA-33':{nome:'Gironda'}},
    caminhos:{10:['pais:FRA','estado:FRA-75'],11:['pais:FRA','estado:FRA-33']}});
  p.Busca.atualizar([{city_id:10,name:'Paris',country:'France'},{city_id:11,name:'Bordéus',country:'France'}]);
  p.digitar('paris');
  assert.deepEqual(p.itens(),['Paris, França']);
  p.digitar('bord');
  assert.deepEqual(p.itens(),['Bordéus, Gironda, França']);
});

test('antes de os estados carregarem aparece o país; depois a lista se refaz com o estado',()=>{
  const p=pagina({regioes:{'pais:BRA':{nome:'Brasil'}},caminhos:{4:['pais:BRA']}});
  p.Busca.atualizar([{city_id:4,name:'Santos',country:'Brazil'}]);
  p.digitar('san');
  assert.deepEqual(p.itens(),['Santos, Brasil']);
  p.lista.hidden=false;
  p.estado.regioes={...BRASIL};
  p.estado.caminhos={4:['pais:BRA','estado:SP']};
  p.Busca.redesenhar();
  assert.deepEqual(p.itens(),['Santos, SP']);
});

test('escolher uma sugestao abre a cidade e deixa so o nome no campo',()=>{
  const p=pagina({regioes:BRASIL,caminhos:{4:['pais:BRA','estado:SP']}});
  p.Busca.atualizar([{city_id:4,name:'Santos',country:'Brazil'}]);
  p.digitar('santos');
  p.campo.ouvintes.keydown({key:'Enter',preventDefault(){}});
  assert.deepEqual(p.abertas,['4']);
  assert.equal(p.campo.value,'Santos');
});
