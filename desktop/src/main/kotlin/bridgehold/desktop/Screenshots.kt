package bridgehold.desktop

import bridgehold.rules.SensiblePlayer

/** `./gradlew :desktop:screenshots --args="<level> <second,second,...> <width>x<height> <folder>"` */
fun main(args: Array<String>) {
    val level = args[0].toInt()
    val moments = args[1].split(',').map { it.toFloat() }
    val (width, height) = args[2].split('x').map { it.toInt() }
    runRobot(width, height, args[3]) {
        start(won = level - 1)
        game.play(level)
        val player = SensiblePlayer()
        for (moment in moments) {
            play(player, until = moment)
            photo("level$level-${moment.toInt()}s")
        }
    }
}
