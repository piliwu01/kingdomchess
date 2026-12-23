# 等第四卷補畫（runy.sh）結束 → 重試因額度沒畫成的 → 接著畫第五卷
O="$1"; cd /d/kingdomchess/art/prompts
until grep -q "x11 done" "$O" && grep -q "x8 done" "$O"; do sleep 60; done; sleep 5
one() { for t in 1 2 3; do codex exec --skip-git-repo-check -s workspace-write -C "D:/kingdomchess/art" - < $1.txt > $1.log 2>&1 && break; grep -q "usage limit" $1.log || break; sleep 5400; done; echo $1 done; }
export -f one
L=$(for j in x9 x10 x1b x6 x7 x8 x11; do grep -q "usage limit" $j.log && echo $j; done)
[ -n "$L" ] && { echo "重試 $L"; printf '%s\n' $L | xargs -P 4 -I{} bash -c 'one {}'; }
bash runv5.sh
