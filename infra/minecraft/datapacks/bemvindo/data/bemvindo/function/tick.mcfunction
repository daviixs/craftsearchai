execute as @a[tag=!bemvindo.ok,tag=!bemvindo.novo] run function bemvindo:inicia
execute as @a[tag=bemvindo.novo] run scoreboard players remove @s bv_tempo 1
execute as @a[tag=bemvindo.novo,scores={bv_tempo=..0}] run function bemvindo:envia
