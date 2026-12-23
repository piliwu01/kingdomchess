cd /d/kingdomchess/art/prompts
ls w*.txt | sed 's/.txt//' | sort -V | xargs -P 5 -I{} sh -c 'codex exec --skip-git-repo-check -s workspace-write -C "D:/kingdomchess/art" - < {}.txt > {}.log 2>&1; echo {} done $?'
ls ../raw | wc -l
