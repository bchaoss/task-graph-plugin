import type { DependencyExpression } from '../../protocol/src/dependency-expression'
import type { OrChoice } from '../../protocol/src/selection'
import type { TaskGraph } from '../../protocol/src/task-graph'
import type { UnresolvedOrChoice } from './selection'

export interface DependencyEvaluation {
  satisfied: boolean
  missing_node_ids: string[]
  unresolved_or_choices: UnresolvedOrChoice[]
  issues: { code: string, message: string }[]
}

function choiceKey(taskNodeId: string, expressionId: string): string {
  return JSON.stringify([taskNodeId, expressionId])
}

export function evaluateNodeDependencies(
  graph: TaskGraph,
  nodeId: string,
  satisfiedNodeIds: Iterable<string>,
  orChoices: OrChoice[],
): DependencyEvaluation {
  const node = graph.nodes.find(item => item.id === nodeId)
  const nodes = new Map(graph.nodes.map(item => [item.id, item]JJBÛÛÝØ]\ÙYYH]ÈÙ]
Ø]\ÙYYÙRYÊBÛÛÝÚÚXÙ\ÈH]ÈX\
ÜÚÚXÙ\ËX\
ÚÚXÙHOØÚÚXÙRÙ^JÚÚXÙK\Ú×ÛÙWÚYÚÚXÙK^\ÜÚ[ÛÚY
KÚÚXÙWJJBÛÛÝZ\ÜÚ[ÈH]ÈÙ]Ý[Ï
BÛÛÝ[\ÛÛY[\ÛÛYÜÚÚXÙV×HH×BÛÛÝ\ÜÝY\Î\[[ÞQ][X][ÛÉÚ\ÜÝY\É×HH×BÛÛÝ\Ú]YH]ÈÙ]Ý[Ï
B[Ý[Û][X]Q^\ÜÚ[ÛÊ^\ÜÚ[ÛÎ\[[ÞQ^\ÜÚ[Û×KÝÛ\YÝ[ÊNÚYÂÜ
ÛÛÝ^\ÜÚ[ÛÙ^\ÜÚ[ÛÊHÂY
	ÛÙWÚY	È[^\ÜÚ[ÛHÂY
[Ù\Ë\Ê^\ÜÚ[ÛÙWÚY
JHÂ\ÜÝY\Ë\Ú
ÈÛÙN	Ù\[[ÞK[\ÛÛYÜY\[ÙIËY\ÜØYÙN[ÛÝÛ\\]Z\Ú]HÙHÙ^\ÜÚ[ÛÙWÚYHJBB[ÙHY
\Ø]\ÙYY\Ê^\ÜÚ[ÛÙWÚY
JHÂZ\ÜÚ[ËY
^\ÜÚ[ÛÙWÚY
BB[ÙHÂ][X]SÙJ^\ÜÚ[ÛÙWÚY
BBÛÛ[YBBÛÛÝÚÚXÙHHÚÚXÙ\ËÙ]
ÚÚXÙRÙ^JÝÛ\Y^\ÜÚ[Û^\ÜÚ[ÛÚY
JBY
XÚÚXÙJHÂ[\ÛÛY\Ú
Â\Ú×ÛÙWÚYÝÛ\Y^\ÜÚ[ÛÚY^\ÜÚ[Û^\ÜÚ[ÛÚY]Z[XWØ[ÚÚYÎ^\ÜÚ[Û[WÛÙX\
[ÚO[Ú[ÚÚY
KJBÛÛ[YBBÛÛÝ[ÚH^\ÜÚ[Û[WÛÙ[
][HO][K[ÚÚYOOHÚÚXÙK[ÚÚY
BY
X[Ú
HÂ\ÜÝY\Ë\Ú
ÈÛÙN	ÜÙ[XÝ[Û[[YØ[Ú	ËY\ÜØYÙN[ÛÝÛ[ÚØÚÚXÙK[ÚÚYHÜ^\ÜÚ[ÛÙ^\ÜÚ[Û^\ÜÚ[ÛÚYHJBÛÛ[YBB][X]Q^\ÜÚ[ÛÊ[Ú\]Z\\ËÝÛ\Y
BBB[Ý[Û][X]SÙJÝ\[YÝ[ÊNÚYÂY
\Ú]Y\ÊÝ\[Y
JB]\\Ú]YY
Ý\[Y
BÛÛÝÝ\[HÙ\ËÙ]
Ý\[Y
BY
Ý\[
B][X]Q^\ÜÚ[ÛÊÝ\[\]Z\\ÈÏÈ×KÝ\[Y
BBY
[ÙJHÂ\ÜÝY\Ë\Ú
ÈÛÙN	ÜÙ[XÝ[Û[ÛÝÛÛÙIËY\ÜØYÙNÙHÛÙRYHÙ\ÈÝ^\ÝJBB[ÙHÂ][X]SÙJÙRY
BB]\ÂØ]\ÙYYZ\ÜÚ[ËÚ^HOOH	[\ÛÛY[ÝOOH	\ÜÝY\Ë[ÝOOHZ\ÜÚ[×ÛÙWÚYÎËZ\ÜÚ[×K[\ÛÛYÛÜØÚÚXÙ\Î[\ÛÛY\ÜÝY\ËBB