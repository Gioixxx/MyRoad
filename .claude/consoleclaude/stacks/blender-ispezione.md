# Blender — Ispezione di un'animazione

> **Revisione doc:** 2026-10

## Principio
Un'animazione si controlla con i numeri, non solo con l'occhio: un fotogramma fermo nasconde lo scivolamento di un piede, due oggetti che si attraversano o un loop che scatta. Prima si legge la scena con uno script e si misura; poi si guardano i fotogrammi per ciò che i numeri non dicono (forma, ritmo, leggibilità). Le regole di base, gli strumenti e il blocco dei render sono in `.claude/consoleclaude/stacks/blender.md`.

## Regole
- **Strumenti.** Con `mcp__actions__list` e `mcp__actions__run` si lanciano le azioni `blender-stills` e `blender-find`; se quegli strumenti non ci sono, si usa `blender-kit.ps1` come descritto in `.claude/consoleclaude/stacks/blender.md`. Un ciclo di controllo non lancia mai un render intero: bastano i fotogrammi scelti, a 640 px (il default di `stills`) e 16 campioni.
- **Le misure vanno nella scena, non nel lanciatore.** Si scrive una funzione di misura nella scena (o in un file accanto) che, prima di `sk.render(...)`, passa sui fotogrammi scelti e stampa righe con un prefisso fisso (`MISURA`). Blender scrive tutto nel registro `blender-kit.log` della cartella di uscita: lo si legge con `Grep "MISURA"`, senza riempire il contesto.
- **Prima di leggere una posizione**: `bpy.context.scene.frame_set(f)` e poi `bpy.context.view_layer.update()`. Senza l'aggiornamento `matrix_world` dà la posa del fotogramma precedente.
- **Soglie dichiarate.** Ogni misura ha una tolleranza scritta nello script (per esempio 0,005 unità per un piede fermo) e l'esito è un numero accanto alla soglia, non «sembra a posto».
- **Si controlla anche ciò che è fuori campo**: ciò che la camera non inquadra in questo fotogramma può entrare nel prossimo.

## Cosa si controlla
| Controllo | Come si misura | Rosso se |
|---|---|---|
| Orientamento | Assi di Blender: Z in alto, X a destra, Y in profondità; la camera sta su Y negativo e guarda verso +Y, quindi il davanti di un personaggio guarda verso -Y. Si legge la direzione del davanti dall'asse locale e si confronta con la camera | il davanti è girato, o la scena è capovolta rispetto al previsto |
| Scala | Altezza e larghezza (`dimensions`) degli oggetti principali rispetto a un riferimento unico; scala applicata, nessuna scala non uniforme su un genitore | un oggetto è 10 volte più grande del vicino, o ha `scale` diverso da 1 senza motivo |
| Pose ai fotogrammi chiave | Per ogni chiave, posizione e rotazione dei punti che contano (testa, mani, piedi, oggetto in mano) e il confronto con la posa che il disegno dichiara | un valore si discosta più della tolleranza, o la posa tra due chiavi passa per un valore assurdo |
| Piedi che scivolano | Nei fotogrammi in cui il piede è a terra (altezza del punto entro la tolleranza dal pavimento) si confronta la posizione nel mondo del punto di contatto con quella del fotogramma precedente | lo spostamento in X/Y supera la soglia mentre il piede è a terra |
| Compenetrazioni | Alla stessa posa, le sovrapposizioni fra due mesh (mano e corpo, piede e pavimento, oggetto e mano) | ci sono coppie di facce sovrapposte, o un punto del piede sta sotto il pavimento oltre la tolleranza |
| Loop che si richiude | Il salto dall'ultimo al primo fotogramma, confrontato con i passi interni al ciclo (il passo vicino alla giunzione può essere naturalmente più lungo, per esempio all'impatto). N+1 non è un fotogramma della scena: oltre l'ultima chiave la posa resta quella di N | il salto supera di un fattore dichiarato il passo massimo del ciclo (scatto), o è quasi zero mentre i passi vicini si muovono (fotogramma doppio in fondo) |

## Pattern
Posizione nel mondo di un osso o di un oggetto, fotogramma per fotogramma:

```python
import bpy

def pos(ob, osso=None):
    """Posizione nel mondo dell'oggetto, o della testa dell'osso (ob armatura)."""
    bpy.context.view_layer.update()
    if osso:
        return (ob.matrix_world @ ob.pose.bones[osso].head).copy()
    return ob.matrix_world.translation.copy()

def piedi_che_scivolano(ob, osso, frames, quota_terra=0.02, soglia=0.005):
    """Stampa lo spostamento in X/Y fra due fotogrammi consecutivi mentre il piede è a terra."""
    sc = bpy.context.scene
    prec = None
    for f in frames:
        sc.frame_set(f)
        p = pos(ob, osso)
        a_terra = p.z <= quota_terra
        if a_terra and prec is not None and prec[1]:
            d = ((p.x - prec[0].x) ** 2 + (p.y - prec[0].y) ** 2) ** 0.5
            print(f"MISURA piede {osso} f={f} sposta={d:.4f} {'ROSSO' if d > soglia else 'ok'}")
        prec = (p, a_terra)
```

Compenetrazioni fra due mesh e chiusura del loop:

```python
from mathutils.bvhtree import BVHTree

def bvh_mondo(ob, dg):
    """Albero delle facce in coordinate del mondo (FromObject userebbe lo spazio locale dell'oggetto)."""
    ev = ob.evaluated_get(dg)
    me = ev.to_mesh()
    vs = [ev.matrix_world @ v.co for v in me.vertices]
    fs = [p.vertices[:] for p in me.polygons]
    ev.to_mesh_clear()
    return BVHTree.FromPolygons(vs, fs)

def compenetrazioni(a, b, f):
    """Numero di coppie di facce sovrapposte fra le mesh a e b al fotogramma f."""
    bpy.context.scene.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get()
    return len(bvh_mondo(a, dg).overlap(bvh_mondo(b, dg)))

def loop_chiuso(ob, osso, f_primo, f_fine, fattore=1.5, soglia=0.001):
    """La giunzione f_fine -> f_primo deve essere un passo come gli altri del ciclo.

    Le chiavi stanno sui fotogrammi f_primo..f_fine: f_fine + 1 non e' un fotogramma della scena
    (oltre l'ultima chiave la posa resta quella di f_fine), quindi non si misura li'."""
    sc = bpy.context.scene
    p = []
    for f in range(f_primo, f_fine + 1):
        sc.frame_set(f)
        p.append(pos(ob, osso))
    passi = [(b - a).length for a, b in zip(p, p[1:])]         # i passi interni al ciclo
    salto = (p[0] - p[-1]).length                              # la giunzione: ultimo -> primo
    vicini = (passi[-1] + passi[0]) / 2                        # i due passi accanto alla giunzione
    scatto = salto > fattore * max(passi)                      # piu' grande di ogni passo del ciclo
    doppio = salto <= soglia and vicini > soglia               # quasi zero mentre i vicini si muovono
    print(f"MISURA loop {osso} salto={salto:.5f} passo_max={max(passi):.5f} {'ROSSO' if scatto or doppio else 'ok'}")
```

Il ciclo di controllo:

1. `stills` sui fotogrammi chiave (`1,12,24`), da guardare con Read.
2. Lo stesso lancio stampa le righe `MISURA`; si cercano con `Grep "MISURA" blender-kit.log` nella cartella di uscita.
3. Una riga rossa si corregge nella scena (non nel numero), si rilancia, e si ripete finché è verde.
4. Solo dopo, il render intero, uno alla volta.

## Vedi anche
- Ricette e funzioni di `scene_kit`: `.claude/consoleclaude/stacks/blender-reference.md`
